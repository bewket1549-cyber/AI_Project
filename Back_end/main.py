"""FastAPI backend for smartphone catalog, authentication, prediction, and reporting."""

# Cryptographic, HTTP, database, and text-processing standard-library helpers.
import hashlib
import hmac
import io
import re
import sqlite3
import contextlib
import secrets
import time
import textwrap
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path
from typing import Literal, Optional
from urllib.parse import quote_plus

# API framework, request validation, cross-origin middleware, and PDF utilities.
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
import numpy as np
import pandas as pd
import shap
from pydantic import BaseModel, Field
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    balanced_accuracy_score,
    classification_report,
    cohen_kappa_score,
    confusion_matrix,
    f1_score,
    log_loss,
    matthews_corrcoef,
    precision_score,
    recall_score,
    roc_auc_score,
)

if __package__:
    from .recommendation_model import (
        LINK_COLUMNS,
        LABEL_COLUMN,
        MODEL_FEATURE_COLUMNS,
        SOURCE_LABEL_COLUMN,
        aggregate_feature_contributions,
        build_classifier,
        build_model_features,
        feature_importance_weights,
        normalized_model_group,
        parse_ram_gb,
        price_values,
    )
else:
    from recommendation_model import (
        LINK_COLUMNS,
        LABEL_COLUMN,
        MODEL_FEATURE_COLUMNS,
        SOURCE_LABEL_COLUMN,
        aggregate_feature_contributions,
        build_classifier,
        build_model_features,
        feature_importance_weights,
        normalized_model_group,
        parse_ram_gb,
        price_values,
    )

app = FastAPI(title="Smartphone Recommendation API")
# Values used to display the current price conversion in the frontend.
INR_TO_USD_RATE = 0.010513
EXCHANGE_RATE_DATE = "2026-10-27"
# Keep datasets and local SQLite files beside this backend module.
DATASET_PATH = Path(__file__).with_name("SmartphoneDataset_Catalog_Clean.csv")
TRAINING_DATASET_PATH = Path(__file__).with_name(
    "SmartphoneDataset_Training_Clean.csv"
)
TEST_DATASET_PATH = Path(__file__).with_name("SmartphoneDataset_Test.csv")
AUTH_DATABASE_PATH = Path(__file__).with_name("admin_auth.sqlite3")
POPULARITY_DATABASE_PATH = Path(__file__).with_name("phone_popularity.sqlite3")
# Admin sessions last eight hours; password hashing repeats the work many times.
SESSION_TTL_SECONDS = 8 * 60 * 60
PASSWORD_ITERATIONS = 310_000
# Bounds used by approximate search and new-phone input validation.
TEXT_SEARCH_THRESHOLD = 0.72
PREDICTION_MAX_PRICE_USD = 10_000.0
# Match the CSV column names used throughout preprocessing and API responses.
ID_COLUMN = "Phone_ID"
SOURCE_DATASET_COLUMNS = (
    ID_COLUMN,
    "Model",
    *MODEL_FEATURE_COLUMNS,
    "Rating",
    SOURCE_LABEL_COLUMN,
    *LINK_COLUMNS,
)
EXPECTED_SOURCE_COLUMNS = {
    *SOURCE_DATASET_COLUMNS,
}

# Development CORS setup; restrict allowed origins before public deployment.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def validate_source_dataset(dataset_name, dataset):
    """Validate a catalog, training, or test dataset before it is used."""
    # Fail at startup rather than serving requests from malformed source data.
    unexpected_columns = set(dataset.columns).difference(EXPECTED_SOURCE_COLUMNS)
    missing_columns = EXPECTED_SOURCE_COLUMNS.difference(dataset.columns)
    if unexpected_columns:
        raise ValueError(
            f"The {dataset_name} dataset contains unexpected columns: "
            f"{sorted(unexpected_columns)}"
        )
    if missing_columns:
        raise ValueError(
            f"The {dataset_name} dataset is missing columns: "
            f"{sorted(missing_columns)}"
        )
    if dataset.empty:
        raise ValueError(f"The {dataset_name} dataset has no rows.")
    if dataset[ID_COLUMN].isna().any() or dataset[ID_COLUMN].duplicated().any():
        raise ValueError(f"The {dataset_name} dataset has invalid phone IDs.")
    numeric_ratings = pd.to_numeric(dataset["Rating"], errors="coerce")
    invalid_ratings = numeric_ratings.isna() & dataset["Rating"].notna()
    if (
        dataset["Model"].isna().any()
        or dataset["Model"].astype(str).str.strip().eq("").any()
        or invalid_ratings.any()
        or (
            dataset_name != "catalog"
            and numeric_ratings.isna().any()
        )
    ):
        raise ValueError(f"The {dataset_name} dataset has invalid phone metadata.")
    if not set(pd.to_numeric(dataset[SOURCE_LABEL_COLUMN], errors="coerce")).issubset(
        {0, 1}
    ):
        raise ValueError(
            f"The {dataset_name} dataset must use binary {SOURCE_LABEL_COLUMN} labels."
        )
    if dataset[list(MODEL_FEATURE_COLUMNS)].isna().any().any():
        raise ValueError(f"The {dataset_name} dataset has missing model features.")


raw_df = pd.read_csv(DATASET_PATH)
# Training and evaluation stay separate; the test set is never fitted to the model.
raw_training_df = pd.read_csv(TRAINING_DATASET_PATH)
raw_test_df = pd.read_csv(TEST_DATASET_PATH)
for dataset_name, dataset in (
    ("catalog", raw_df),
    ("training", raw_training_df),
    ("test", raw_test_df),
):
    validate_source_dataset(dataset_name, dataset)

if set(raw_training_df[ID_COLUMN]) & set(raw_test_df[ID_COLUMN]):
    raise ValueError("A phone ID appears in both training and test datasets.")
if raw_df.drop(columns=[SOURCE_LABEL_COLUMN]).duplicated().any():
    raise ValueError("The smartphone dataset contains duplicate phone records.")


def build_api_dataset(source):
    # Add display-friendly fields without changing the model's source columns.
    """Function build_api_dataset."""
    frame = source.copy()
    frame["Price"] = frame["Price_USD"].map(lambda value: f"${value:.2f}")
    frame["Specification"] = frame["Network_Connectivity"]
    frame["RAM"] = frame["RAM_GB"].map(lambda value: f"{value:g} GB RAM")
    frame["Internal_Storage"] = frame["Storage_GB"].map(
        lambda value: f"{value:g} GB" if value > 0 else "Not listed"
    )
    for column in ("Has_Fingerprint", "Has_Face_Unlock"):
        frame[column] = frame[column].map(
            {
                1: "Yes",
                1.0: "Yes",
                "1": "Yes",
                "1.0": "Yes",
                0: "No",
                0.0: "No",
                "0": "No",
                "0.0": "No",
            }
        ).fillna("Not listed")
    frame[LABEL_COLUMN] = frame[SOURCE_LABEL_COLUMN].map(
        {1: "Recommended", 0: "Not Recommended"}
    )
    return frame


df = build_api_dataset(raw_df)
training_df = build_api_dataset(raw_training_df)
test_df = build_api_dataset(raw_test_df)
df["_price_usd"] = price_values(df)
training_df["_price_usd"] = price_values(training_df)
test_df["_price_usd"] = price_values(test_df)
for dataset_name, dataset in (
    ("catalog", df),
    ("training", training_df),
    ("test", test_df),
):
    if dataset["_price_usd"].isna().any():
        raise ValueError(f"The {dataset_name} dataset has invalid smartphone prices.")

PREDICTION_INPUT_RANGES = {
    api_field: {
        "minimum": float(training_df[column].min()),
        "maximum": float(training_df[column].max()),
    }
    for api_field, column in (
        ("price_usd", "Price_USD"),
        ("ram_gb", "RAM_GB"),
        ("storage_gb", "Storage_GB"),
        ("battery_mah", "Battery_mAh"),
        ("refresh_rate_hz", "Refresh_Rate_Hz"),
    )
}
# Typical price limits are used for warnings and as a fallback comparison price.
PREDICTION_TIER_PRICE_RANGES = {
    "Budget": {"minimum": 60.0, "maximum": 175.0},
    "Mid-Range": {"minimum": 180.0, "maximum": 600.0},
    "Flagship": {"minimum": 650.0, "maximum": 1500.0},
}
PREDICTION_INPUT_RANGES["price_usd"] = {
    "minimum": min(
        price_range["minimum"]
        for price_range in PREDICTION_TIER_PRICE_RANGES.values()
    ),
    "maximum": PREDICTION_MAX_PRICE_USD,
}


@contextlib.contextmanager
def get_auth_connection():
    """Open a context-managed SQLite connection for admin authentication."""
    # Give each authentication operation its own SQLite connection.
    connection = sqlite3.connect(AUTH_DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    try:
        with connection:
            yield connection
    finally:
        connection.close()


@contextlib.contextmanager
def get_popularity_connection():
    """Open a context-managed SQLite connection for popularity data."""
    # Keep ratings and popularity separate from admin credentials.
    connection = sqlite3.connect(POPULARITY_DATABASE_PATH, timeout=10)
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def initialize_auth_database():
    """Create the admin account and session tables."""
    with get_auth_connection() as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS admin_account (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                full_name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_salt BLOB NOT NULL,
                password_hash BLOB NOT NULL,
                created_at INTEGER NOT NULL
            )
            """
        )
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS admin_sessions (
                token_hash TEXT PRIMARY KEY,
                expires_at INTEGER NOT NULL
            )
            """
        )


initialize_auth_database()


def initialize_popularity_database():
    """Create tables used to store phone search interest and ratings."""
    with get_popularity_connection() as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS phone_search_interest (
                phone_id INTEGER PRIMARY KEY,
                search_count INTEGER NOT NULL DEFAULT 0 CHECK (search_count >= 0)
            )
            """
        )
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS phone_ratings (
                phone_id INTEGER PRIMARY KEY,
                rating_sum REAL NOT NULL CHECK (rating_sum >= 0),
                rating_count INTEGER NOT NULL CHECK (rating_count > 0)
            )
            """
        )


initialize_popularity_database()

# Fit once at startup and reuse the same classifier for API requests.
model = build_classifier(training_df)
model_feature_importance = feature_importance_weights(model)
model_feature_importance_by_name = {
    item["feature"]: item["importance_percentage"]
    for item in model_feature_importance
}
training_model_features = build_model_features(training_df)
transformed_training_features = model.named_steps[
    "preprocessing"
].transform(training_model_features)
background_count = min(100, len(training_model_features))
background_positions = np.linspace(
    0, len(training_model_features) - 1, background_count, dtype=int
)
explanation_background = transformed_training_features[background_positions]
if hasattr(explanation_background, "toarray"):
    explanation_background = explanation_background.toarray()
model_explainer = shap.TreeExplainer(
    model.named_steps["classifier"],
    data=explanation_background,
    feature_perturbation="interventional",
    model_output="probability",
)


def recommendation_decision(features):
    """Return the winning class, its confidence, and both class probabilities."""
    probabilities = model.predict_proba(features)[0]
    prediction = str(model.classes_[int(probabilities.argmax())])
    confidence = float(probabilities.max() * 100)
    return prediction, confidence, probabilities


def recommended_shap_contributions(features):
    """Explain one phone's Recommended probability and return its SHAP baseline."""
    transformed_features = model.named_steps["preprocessing"].transform(features)
    if hasattr(transformed_features, "toarray"):
        transformed_features = transformed_features.toarray()
    shap_values = model_explainer.shap_values(transformed_features)
    recommended_index = list(model.classes_).index("Recommended")
    feature_count = transformed_features.shape[1]

    # SHAP versions can return class values as either a list or an array.
    if isinstance(shap_values, list):
        selected_values = np.asarray(shap_values[recommended_index], dtype=float)
        if selected_values.ndim != 2 or selected_values.shape[0] != 1:
            raise ValueError("Unexpected SHAP output shape for the recommendation.")
        selected_values = selected_values[0]
    else:
        values = np.asarray(shap_values, dtype=float)
        if values.ndim == 3 and values.shape[0] == 1:
            selected_values = values[0, :, recommended_index]
        elif (
            values.ndim == 3
            and values.shape[0] == len(model.classes_)
            and values.shape[1] == 1
        ):
            selected_values = values[recommended_index, 0, :]
        elif values.ndim == 2 and values.shape[0] == 1:
            selected_values = values[0]
        else:
            raise ValueError("Unexpected SHAP output shape for the recommendation.")

    if len(selected_values) != feature_count:
        raise ValueError("SHAP output does not match the transformed model features.")

    expected_values = np.asarray(model_explainer.expected_value, dtype=float).reshape(-1)
    if len(expected_values) == len(model.classes_):
        expected_recommended_probability = float(
            expected_values[recommended_index]
        )
    elif len(expected_values) == 1:
        expected_recommended_probability = float(expected_values[0])
    else:
        raise ValueError("Unexpected SHAP expected-value shape.")

    return (
        aggregate_feature_contributions(model, selected_values),
        expected_recommended_probability,
    )


def adjust_recommendation_probabilities_for_price(
    probabilities, price_benchmark, price
):
    """Reduce the recommended probability proportionally for a high price."""
    # Apply the product's price rule without changing the model's raw probabilities.
    adjusted = np.asarray(probabilities, dtype=float).copy()
    if price <= price_benchmark:
        return adjusted

    recommended_index = list(model.classes_).index("Recommended")
    not_recommended_index = list(model.classes_).index("Not Recommended")
    recommended_probability = adjusted[recommended_index] * price_benchmark / float(price)
    adjusted[recommended_index] = recommended_probability
    adjusted[not_recommended_index] = 1 - recommended_probability
    return adjusted


def catalog_price_benchmark(input_values):
    """Find a median price for similar catalog phones, or use a tier fallback."""
    def parse_flag(value):
        """Function parse_flag."""
        if str(value).strip().casefold() == "yes":
            return 1.0
        if str(value).strip().casefold() == "no":
            return 0.0
        return np.nan

    # Compare number fields by distance and text fields by simple similarity.
    numeric_features = {
        "ram_gb": ("RAM_GB", parse_ram_gb),
        "storage_gb": ("Storage_GB", float),
        "battery_mah": ("Battery_mAh", float),
        "refresh_rate_hz": ("Refresh_Rate_Hz", float),
        "has_fingerprint": ("Has_Fingerprint", parse_flag),
        "has_face_unlock": ("Has_Face_Unlock", parse_flag),
    }
    text_features = {
        "brand": "Brand",
        "series_tier": "Series_Tier",
        "processor": "Processor",
        "operating_system": "OperatingSystem",
        "display_spec": "Display_Spec",
        "camera_spec": "Camera_Spec",
        "network_connectivity": "Network_Connectivity",
    }
    numeric_targets = {}
    numeric_scales = {}
    for field, (column, parse_value) in numeric_features.items():
        target_value = input_values[field]
        is_flag = field in {"has_fingerprint", "has_face_unlock"}
        target = parse_value(target_value) if is_flag else float(target_value)
        numeric_targets[field] = target
        if is_flag:
            numeric_scales[field] = 1.0
        else:
            catalog_values = pd.to_numeric(
                df[column], errors="coerce"
            ).dropna()
            numeric_scales[field] = max(
                float(catalog_values.max() - catalog_values.min()) * 0.25,
                abs(target) * 0.1,
                1.0,
            )
    scores = []
    # Score each catalog phone against the submitted feature values.
    for _, phone in df.iterrows():
        feature_scores = []
        for field, (column, parse_value) in numeric_features.items():
            target = numeric_targets[field]
            value = parse_value(phone[column])
            if pd.isna(value):
                feature_scores.append(0.0)
                continue
            feature_scores.append(
                max(
                    0.0,
                    1.0
                    - abs(float(value) - target) / numeric_scales[field],
                )
            )

        for field, column in text_features.items():
            target = str(input_values[field]).strip().casefold()
            value = "" if pd.isna(phone[column]) else str(phone[column]).strip().casefold()
            if target == value:
                score = 1.0
            elif target in value or value in target:
                score = 0.85
            else:
                score = SequenceMatcher(None, target, value).ratio()
            feature_scores.append(score)

        scores.append((sum(feature_scores) / len(feature_scores), float(phone["_price_usd"])))

    scores.sort(key=lambda item: item[0], reverse=True)
    # Use up to five close phones; otherwise the caller receives a tier fallback.
    if scores and scores[0][0] >= 0.55:
        comparable_prices = [price for score, price in scores[:5] if score >= 0.55]
        if comparable_prices:
            return float(np.median(comparable_prices)), "similar_phones"

    return (
        float(PREDICTION_TIER_PRICE_RANGES[input_values["series_tier"]]["maximum"]),
        "tier_fallback",
    )


def format_explanation_value(value):
    """Convert numeric and text values into compact explanation strings."""
    if isinstance(value, (int, float, np.integer, np.floating)):
        return f"{float(value):.2f}".rstrip("0").rstrip(".")
    return str(value)


def evaluate_model(test_data):
    """Evaluate the fitted model on held-out test rows."""
    # Report standard binary-class metrics against held-out dataset labels.
    test_labels = test_data[LABEL_COLUMN].astype(str)
    test_features = build_model_features(test_data)
    test_predictions = model.predict(test_features)
    positive_class = "Recommended"
    negative_class = "Not Recommended"
    class_labels = [negative_class, positive_class]
    positive_class_index = list(model.classes_).index(positive_class)
    predicted_probabilities = model.predict_proba(test_features)[
        :, positive_class_index
    ]
    matrix = confusion_matrix(
        test_labels, test_predictions, labels=class_labels
    )
    true_negative, false_positive, false_negative, true_positive = (
        int(value) for value in matrix.ravel()
    )
    specificity = (
        true_negative / (true_negative + false_positive)
        if true_negative + false_positive
        else 0.0
    )
    report = classification_report(
        test_labels,
        test_predictions,
        labels=class_labels,
        output_dict=True,
        zero_division=0,
    )

    def format_class_metrics(metrics):
        """Function format_class_metrics."""
        return {
            metric: round(float(value), 4) if metric != "support" else int(value)
            for metric, value in metrics.items()
        }

    return {
        "test_rows": int(len(test_data)),
        "accuracy": round(float(accuracy_score(test_labels, test_predictions)), 4),
        "balanced_accuracy": round(
            float(balanced_accuracy_score(test_labels, test_predictions)), 4
        ),
        "precision": round(
            float(
                precision_score(
                    test_labels,
                    test_predictions,
                    pos_label=positive_class,
                    zero_division=0,
                )
            ),
            4,
        ),
        "recall": round(
            float(
                recall_score(
                    test_labels,
                    test_predictions,
                    pos_label=positive_class,
                    zero_division=0,
                )
            ),
            4,
        ),
        "f1": round(
            float(
                f1_score(
                    test_labels,
                    test_predictions,
                    pos_label=positive_class,
                    zero_division=0,
                )
            ),
            4,
        ),
        "specificity": round(specificity, 4),
        "roc_auc": round(
            float(roc_auc_score(test_labels, predicted_probabilities)), 4
        ),
        "average_precision": round(
            float(
                average_precision_score(
                    test_labels,
                    predicted_probabilities,
                    pos_label=positive_class,
                )
            ),
            4,
        ),
        "matthews_correlation_coefficient": round(
            float(matthews_corrcoef(test_labels, test_predictions)), 4
        ),
        "cohen_kappa": round(
            float(cohen_kappa_score(test_labels, test_predictions)), 4
        ),
        "log_loss": round(
            float(
                log_loss(
                    test_labels,
                    model.predict_proba(test_features),
                    labels=model.classes_,
                )
            ),
            4,
        ),
        "per_class_metrics": {
            label: format_class_metrics(report[label])
            for label in class_labels
        },
        "macro_avg": format_class_metrics(report["macro avg"]),
        "weighted_avg": format_class_metrics(report["weighted avg"]),
        "confusion_matrix": {
            "labels": class_labels,
            "matrix": matrix.tolist(),
            "true_negative": true_negative,
            "false_positive": false_positive,
            "false_negative": false_negative,
            "true_positive": true_positive,
        },
        "training_rows": int(len(training_df)),
        "training_model_groups": int(training_df["Model"].map(normalized_model_group).nunique()),
        "test_model_groups": int(test_data["Model"].map(normalized_model_group).nunique()),
    }


model_metrics = evaluate_model(test_df)


@app.get("/model/metrics")
def get_model_metrics():
    """Return model quality, feature importance, and training metrics."""
    # The precision score treats Recommended as the positive class.
    return {
        "model": "RandomForestClassifier",
        "text_features": (
            "TF-IDF word and word-pair features from camera and display "
            "specifications"
        ),
        "target": SOURCE_LABEL_COLUMN,
        "feature_columns": list(MODEL_FEATURE_COLUMNS),
        "excluded_columns": [ID_COLUMN, "Model", "Rating", *LINK_COLUMNS],
        "label_source": "Dataset-provided recommendation labels; not human-verified",
        "feature_importance_method": (
            "Random Forest impurity importance aggregated across encoded "
            "columns for each original attribute; relative model usage, not "
            "a measure of whether an attribute value is good or bad."
        ),
        "feature_importance": model_feature_importance,
        **model_metrics,
    }


def persist_dataset(updated_df):
    """Write a complete updated catalog atomically to disk."""
    # Replace the catalog only after the complete temporary CSV has been written.
    temporary_path = DATASET_PATH.with_suffix(".tmp")
    source = updated_df.loc[:, SOURCE_DATASET_COLUMNS].copy()
    for column in ("Has_Fingerprint", "Has_Face_Unlock"):
        source[column] = source[column].map(
            {"Yes": 1, "No": 0}
        ).fillna(source[column])
    source.to_csv(
        temporary_path, index=False, encoding="utf-8-sig"
    )
    temporary_path.replace(DATASET_PATH)


def valid_email(email):
    """Validate the expected email format for admin accounts."""
    return bool(re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email.strip()))


def hash_admin_password(password, salt):
    """Hash an admin password with the module's PBKDF2 settings."""
    # Slow salted hashing makes password guessing more expensive.
    return hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, PASSWORD_ITERATIONS
    )


def require_admin(x_admin_token: Optional[str] = Header(default=None)):
    """Allow a protected admin request only when its session token is still valid."""
    if not x_admin_token:
        raise HTTPException(status_code=401, detail="Admin sign-in is required.")
    token_hash = hashlib.sha256(x_admin_token.encode("utf-8")).hexdigest()
    now = int(time.time())
    with get_auth_connection() as connection:
        connection.execute("DELETE FROM admin_sessions WHERE expires_at <= ?", (now,))
        session = connection.execute(
            "SELECT 1 FROM admin_sessions WHERE token_hash = ? AND expires_at > ?",
            (token_hash, now),
        ).fetchone()
    if not session:
        raise HTTPException(status_code=401, detail="Admin session is invalid or expired.")


def create_admin_session(connection):
    """Create a hashed admin session and return its one-time secret token."""
    # Return the secret token once, but store only its hash in SQLite.
    token = secrets.token_urlsafe(32)
    connection.execute(
        "INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, ?)",
        (
            hashlib.sha256(token.encode("utf-8")).hexdigest(),
            int(time.time()) + SESSION_TTL_SECONDS,
        ),
    )
    return token


class AdminLogin(BaseModel):
    """Request model for an existing admin sign-in."""
    email: str = Field(min_length=3, max_length=254)
    password: str


class AdminSignup(BaseModel):
    """Request model for registering the first admin account."""
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=256)


class AdminPhoneInput(BaseModel):
    """Validated request fields used to create or update a catalog phone."""
    model: str = Field(min_length=1, max_length=120)
    brand: str = Field(min_length=1, max_length=80)
    series_tier: Literal["Budget", "Mid-Range", "Flagship"]
    price_usd: float = Field(gt=0)
    processor: str = Field(min_length=1, max_length=120)
    operating_system: str = Field(default="", max_length=80)
    specification: str = Field(default="", max_length=1000)
    ram_gb: int = Field(gt=0, le=1024)
    storage_gb: int = Field(gt=0, le=100000)
    battery_mah: int = Field(gt=0, le=100000)
    display_spec: str = Field(min_length=1, max_length=1000)
    refresh_rate_hz: int = Field(gt=0, le=1000)
    camera_spec: str = Field(min_length=1, max_length=1000)
    has_fingerprint: Literal["Yes", "No", "Not listed"] = "Not listed"
    has_face_unlock: Literal["Yes", "No", "Not listed"] = "Not listed"
    image_search_url: str = Field(default="", max_length=2000)
    video_search_url: str = Field(default="", max_length=2000)
    gif_search_url: str = Field(default="", max_length=2000)


class NewPhonePredictionInput(BaseModel):
    """Validated input fields used to predict a newly described phone."""
    model: str = Field(min_length=1, max_length=120)
    brand: str = Field(min_length=1, max_length=80)
    series_tier: Literal["Budget", "Mid-Range", "Flagship"]
    price_usd: float = Field(
        gt=0,
        le=PREDICTION_MAX_PRICE_USD,
    )
    processor: str = Field(min_length=1, max_length=300)
    ram_gb: float = Field(
        ge=PREDICTION_INPUT_RANGES["ram_gb"]["minimum"],
        le=PREDICTION_INPUT_RANGES["ram_gb"]["maximum"],
    )
    storage_gb: float = Field(
        ge=PREDICTION_INPUT_RANGES["storage_gb"]["minimum"],
        le=PREDICTION_INPUT_RANGES["storage_gb"]["maximum"],
    )
    battery_mah: float = Field(
        ge=PREDICTION_INPUT_RANGES["battery_mah"]["minimum"],
        le=PREDICTION_INPUT_RANGES["battery_mah"]["maximum"],
    )
    display_spec: str = Field(min_length=1, max_length=1000)
    refresh_rate_hz: float = Field(
        ge=PREDICTION_INPUT_RANGES["refresh_rate_hz"]["minimum"],
        le=PREDICTION_INPUT_RANGES["refresh_rate_hz"]["maximum"],
    )
    camera_spec: str = Field(min_length=1, max_length=1000)
    operating_system: str = Field(min_length=1, max_length=120)
    network_connectivity: str = Field(min_length=1, max_length=500)
    has_fingerprint: Literal["Yes", "No"]
    has_face_unlock: Literal["Yes", "No"]


def prediction_input_consistency_error(input_values):
    """Check cross-field brand, processor, and price consistency."""
    # Check relationships between fields that independent type checks cannot catch.
    tier = input_values["series_tier"]
    price = float(input_values["price_usd"])
    tier_price_range = PREDICTION_TIER_PRICE_RANGES[tier]
    if price < tier_price_range["minimum"]:
        return (
            f"This price is below the typical minimum for {tier} phones and "
            "may indicate a counterfeit. Verify the phone and price before "
            f"continuing. Typical prices start at "
            f"${tier_price_range['minimum']:.2f}."
        )

    brand = input_values["brand"].strip().casefold()
    processor = input_values["processor"].strip()
    apple_chip = bool(
        re.search(r"\b(?:apple\s+)?a\d{1,2}\s*(?:bionic)?\b", processor, re.I)
        or re.search(r"\bbionic\b", processor, re.I)
    )
    google_tensor = bool(re.search(r"\btensor\b", processor, re.I))
    if apple_chip and brand != "apple":
        return "Apple A-series and Bionic processors require the Apple brand."
    if brand == "apple" and not apple_chip:
        return "Apple phones require an Apple A-series or Bionic processor."
    if google_tensor and brand != "google":
        return "Google Tensor processors require the Google brand."
    if brand == "google" and not google_tensor:
        return "Google phones require a Google Tensor processor."
    return None


class PhoneSearchInterest(BaseModel):
    """Search filters submitted by the frontend popularity feature."""
    min_price: Optional[float] = None
    max_price: Optional[float] = None
    ram_gb: Optional[int] = None
    storage_gb: Optional[int] = None
    battery_mah: Optional[int] = None
    refresh_rate_hz: Optional[int] = None
    display_spec: Optional[str] = None
    camera_spec: Optional[str] = None
    model: Optional[str] = None
    processor: Optional[str] = None
    operating_system: Optional[str] = None
    specification: Optional[str] = None
    has_fingerprint: Optional[Literal["Yes", "No", "Not listed"]] = None
    has_face_unlock: Optional[Literal["Yes", "No", "Not listed"]] = None


class PhoneRatingInput(BaseModel):
    """One user rating submitted for a phone."""
    rating: float = Field(ge=0, le=100)


def admin_phone_record(phone):
    """Convert a catalog row into fields accepted by the admin editor."""
    # Convert a catalog row into the clean field names expected by the editor.
    def text_value(column):
        """Function text_value."""
        value = phone[column]
        return "" if pd.isna(value) else str(value)

    rating = pd.to_numeric(
        pd.Series([phone["Rating"]]), errors="coerce"
    ).iloc[0]
    return {
        "phone_id": int(phone["Phone_ID"]),
        "model": text_value("Model"),
        "brand": text_value("Brand"),
        "series_tier": text_value("Series_Tier"),
        "price_usd": float(phone["_price_usd"]),
        "rating": float(rating) if pd.notna(rating) else None,
        "processor": text_value("Processor"),
        "operating_system": text_value("OperatingSystem"),
        "specification": text_value("Specification"),
        "ram_gb": int(parse_ram_gb(phone["RAM"])),
        "storage_gb": int(phone["Storage_GB"]),
        "battery_mah": int(phone["Battery_mAh"]),
        "display_spec": text_value("Display_Spec"),
        "refresh_rate_hz": int(phone["Refresh_Rate_Hz"]),
        "camera_spec": text_value("Camera_Spec"),
        "has_fingerprint": text_value("Has_Fingerprint"),
        "has_face_unlock": text_value("Has_Face_Unlock"),
        "image_search_url": text_value("Image_Search_URL"),
        "video_search_url": text_value("Video_Search_URL"),
        "gif_search_url": text_value("GIF_Search_URL"),
    }


def apply_admin_phone(phone, values, phone_id):
    """Apply admin form values to a catalog row."""
    # Map editable API values back to the catalog's stored column names.
    updated = phone.copy()
    query = quote_plus(
        f'{values["model"]} {values["ram_gb"]}GB RAM {values["storage_gb"]}GB storage'
    )
    updated.update(
        {
            "Phone_ID": int(phone_id),
            "Model": values["model"].strip(),
            "Brand": values["brand"].strip(),
            "Series_Tier": values["series_tier"],
            "Price_USD": values["price_usd"],
            "Price": f'${values["price_usd"]:.2f}',
            "Specification": values["specification"].strip() or (
                f'{values["ram_gb"]} GB RAM, {values["storage_gb"]} GB storage, '
                f'{values["battery_mah"]} mAh battery, '
                f'{values["display_spec"].strip()}'
            ),
            "Processor": values["processor"].strip(),
            "OperatingSystem": values["operating_system"].strip(),
            "RAM_GB": values["ram_gb"],
            "RAM": f'{values["ram_gb"]} GB RAM',
            "Internal_Storage": f'{values["storage_gb"]} GB',
            "Storage_GB": values["storage_gb"],
            "Battery_mAh": values["battery_mah"],
            "Display_Spec": values["display_spec"].strip(),
            "Refresh_Rate_Hz": values["refresh_rate_hz"],
            "Camera_Spec": values["camera_spec"].strip(),
            "Has_Fingerprint": values["has_fingerprint"].strip(),
            "Has_Face_Unlock": values["has_face_unlock"].strip(),
            "Network_Connectivity": values["specification"].strip()
            or "Not listed",
            "Image_Search_URL": values["image_search_url"].strip()
            or f"https://www.google.com/search?tbm=isch&q={query}",
            "Video_Search_URL": values["video_search_url"].strip()
            or f"https://www.youtube.com/results?search_query={query}",
            "GIF_Search_URL": values["gif_search_url"].strip()
            or f"https://tenor.com/search/{query}-gifs",
        }
    )
    return updated


def save_admin_dataset(updated_df):
    """Persist an edited catalog and refresh the in-memory catalog."""
    # Persist first, then replace the in-memory catalog used by API routes.
    global df
    updated_df["_price_usd"] = price_values(updated_df)
    persist_dataset(updated_df)
    df = updated_df


class PhoneRecommendationInput(BaseModel):
    """Validated preferences used to search and recommend catalog phones."""
    max_price: Optional[float] = Field(default=None, gt=0)
    model: Optional[str] = Field(default=None, max_length=120)
    ram_gb: Optional[int] = Field(default=None, gt=0, le=1024)
    storage_gb: Optional[int] = Field(default=None, gt=0, le=100000)
    battery_mah: Optional[int] = Field(default=None, gt=0, le=100000)
    refresh_rate_hz: Optional[int] = Field(default=None, gt=0, le=1000)
    display_spec: Optional[str] = Field(default=None, max_length=1000)
    camera_spec: Optional[str] = Field(default=None, max_length=1000)
    processor: Optional[str] = Field(default=None, max_length=120)
    operating_system: Optional[str] = Field(default=None, max_length=80)
    specification: Optional[str] = Field(default=None, max_length=1000)
    has_fingerprint: Optional[Literal["Yes", "No", "Not listed"]] = None
    has_face_unlock: Optional[Literal["Yes", "No", "Not listed"]] = None
    offset: int = Field(default=0, ge=0)
    limit: int = Field(default=24, ge=1, le=100)


@app.get("/phones/options")
def get_phone_filter_options():
    """Function get_phone_filter_options."""
    available_phones = df

    def text_options(column):
        """Function text_options."""
        return sorted(
            value
            for value in available_phones[column].dropna().astype(str).unique()
            if value and value != "Not listed"
        )

    def numeric_options(column, integer=True, positive_only=True):
        """Function numeric_options."""
        values = pd.to_numeric(
            available_phones[column], errors="coerce"
        ).dropna().unique()
        values = sorted(
            value for value in values if value > 0 or (not positive_only and value == 0)
        )
        return [int(value) for value in values] if integer else [float(value) for value in values]

    return {
        "ram_gb": sorted(
            float(value)
            for value in available_phones["RAM"].map(parse_ram_gb).dropna().unique()
            if value > 0
        ),
        "storage_gb": numeric_options("Storage_GB"),
        "battery_mah": numeric_options("Battery_mAh"),
        "refresh_rate_hz": numeric_options("Refresh_Rate_Hz"),
        "models": text_options("Model"),
        "brands": text_options("Brand"),
        "series_tiers": text_options("Series_Tier"),
        "processors": text_options("Processor"),
        "operating_systems": text_options("OperatingSystem"),
        "specifications": text_options("Specification"),
        "display_specs": text_options("Display_Spec"),
        "camera_specs": text_options("Camera_Spec"),
        "network_connectivities": text_options("Network_Connectivity"),
        "has_fingerprint": sorted(
            available_phones["Has_Fingerprint"].dropna().astype(str).unique()
        ),
        "has_face_unlock": sorted(
            available_phones["Has_Face_Unlock"].dropna().astype(str).unique()
        ),
        "cameras": text_options("Camera_Spec"),
        "prices": numeric_options("_price_usd", integer=False),
        "min_price": float(available_phones["_price_usd"].min()),
        "max_price": float(available_phones["_price_usd"].max()),
        "prediction_input_ranges": PREDICTION_INPUT_RANGES,
        "prediction_tier_price_ranges": PREDICTION_TIER_PRICE_RANGES,
        "inr_to_usd_rate": INR_TO_USD_RATE,
        "exchange_rate_date": EXCHANGE_RATE_DATE,
    }


@app.get("/phones")
def search_phones(
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    ram_gb: Optional[int] = None,
    storage_gb: Optional[int] = None,
    battery_mah: Optional[int] = None,
    refresh_rate_hz: Optional[int] = None,
    display_spec: Optional[str] = None,
    camera_spec: Optional[str] = None,
    model: Optional[str] = None,
    processor: Optional[str] = None,
    operating_system: Optional[str] = None,
    specification: Optional[str] = None,
    has_fingerprint: Optional[Literal["Yes", "No", "Not listed"]] = None,
    has_face_unlock: Optional[Literal["Yes", "No", "Not listed"]] = None,
    sort: Literal["model", "price_asc", "price_desc"] = "model",
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=60, ge=1, le=100),
):
    """Return a page of catalog phones ranked against the supplied filters."""
    preferences = {
        key: value
        for key, value in {
            "min_price": min_price,
            "max_price": max_price,
            "ram_gb": ram_gb,
            "storage_gb": storage_gb,
            "battery_mah": battery_mah,
            "refresh_rate_hz": refresh_rate_hz,
            "display_spec": display_spec,
            "camera_spec": camera_spec,
            "model": model,
            "processor": processor,
            "operating_system": operating_system,
            "specification": specification,
            "has_fingerprint": has_fingerprint,
            "has_face_unlock": has_face_unlock,
        }.items()
        if value is not None and value != ""
    }
    ranked = rank_phone_matches(preferences, sort)
    total = len(ranked)
    page = ranked.iloc[offset : offset + limit]
    items = [
        {
            **phone_public_record(phone),
            "exact_match": bool(phone["_exact_match"]),
            "match_score": float(phone["_match_score"]),
        }
        for _, phone in page.iterrows()
    ]
    return {"items": items, "total": total, "offset": offset, "limit": limit}


def phone_public_record(phone):
    """Function phone_public_record."""
    storage = phone["Internal_Storage"]
    storage_gb = pd.to_numeric(phone["Storage_GB"], errors="coerce")
    rating = pd.to_numeric(
        pd.Series([phone["Rating"]]), errors="coerce"
    ).iloc[0]
    if pd.isna(storage) or str(storage).strip().lower() in {"", "unknown", "n/a"}:
        storage = (
            f"{int(storage_gb)} GB"
            if pd.notna(storage_gb) and storage_gb > 0
            else "Not listed"
        )
    return {
        "model": phone["Model"],
        "brand": phone["Brand"],
        "series_tier": phone["Series_Tier"],
        "phone_id": int(phone["Phone_ID"]),
        "price_usd": float(phone["_price_usd"]),
        "rating": float(rating) if pd.notna(rating) else None,
        "processor": phone["Processor"],
        "ram": phone["RAM"],
        "ram_gb": int(parse_ram_gb(phone["RAM"]))
        if pd.notna(parse_ram_gb(phone["RAM"]))
        else None,
        "storage": storage,
        "storage_gb": int(phone["Storage_GB"])
        if pd.notna(phone["Storage_GB"])
        else None,
        "battery_mah": int(phone["Battery_mAh"])
        if pd.notna(phone["Battery_mAh"])
        else None,
        "display_spec": phone["Display_Spec"],
        "refresh_rate_hz": int(phone["Refresh_Rate_Hz"])
        if pd.notna(phone["Refresh_Rate_Hz"])
        else None,
        "camera_spec": phone["Camera_Spec"],
        "operating_system": phone["OperatingSystem"],
        "specification": phone["Specification"],
        "has_fingerprint": phone["Has_Fingerprint"],
        "has_face_unlock": phone["Has_Face_Unlock"],
        "image_search_url": phone["Image_Search_URL"],
        "video_search_url": phone["Video_Search_URL"],
        "gif_search_url": phone["GIF_Search_URL"],
    }


@app.post("/phones/{phone_id}/rating")
def rate_phone(phone_id: int, data: PhoneRatingInput):
    """Update a phone's stored rating total and return its new average."""
    matches = df.index[df["Phone_ID"].astype(str) == str(phone_id)]
    if len(matches) == 0:
        raise HTTPException(status_code=404, detail="Phone not found.")

    index = matches[0]
    with get_popularity_connection() as connection:
        connection.execute("BEGIN IMMEDIATE")
        aggregate = connection.execute(
            """
            SELECT rating_sum, rating_count
            FROM phone_ratings
            WHERE phone_id = ?
            """,
            (phone_id,),
        ).fetchone()
        if aggregate:
            rating_sum, rating_count = aggregate
        else:
            previous_rating = pd.to_numeric(
                pd.Series([df.at[index, "Rating"]]), errors="coerce"
            ).iloc[0]
            rating_sum = float(previous_rating) if pd.notna(previous_rating) else 0
            rating_count = 1 if pd.notna(previous_rating) else 0

        rating_sum += data.rating
        rating_count += 1
        average_rating = round(rating_sum / rating_count, 2)
        connection.execute(
            """
            INSERT INTO phone_ratings (phone_id, rating_sum, rating_count)
            VALUES (?, ?, ?)
            ON CONFLICT(phone_id) DO UPDATE SET
                rating_sum = excluded.rating_sum,
                rating_count = excluded.rating_count
            """,
            (phone_id, rating_sum, rating_count),
        )
        updated_df = df.copy()
        updated_df.at[index, "Rating"] = average_rating
        save_admin_dataset(updated_df)

    return {
        "phone_id": phone_id,
        "rating": average_rating,
        "rating_count": rating_count,
    }


def rank_phone_matches(preferences, sort="model"):
    """Score catalog phones by filter match, then order the closest results first."""
    numeric_columns = {
        "min_price": "_price_usd",
        "max_price": "_price_usd",
        "ram_gb": "RAM",
        "storage_gb": "Storage_GB",
        "battery_mah": "Battery_mAh",
        "refresh_rate_hz": "Refresh_Rate_Hz",
    }
    text_columns = {
        "model": "Model",
        "processor": "Processor",
        "operating_system": "OperatingSystem",
        "specification": "Specification",
        "display_spec": "Display_Spec",
        "camera_spec": "Camera_Spec",
    }
    sensor_columns = {
        "has_fingerprint": "Has_Fingerprint",
        "has_face_unlock": "Has_Face_Unlock",
    }
    scored = []
    reference = df

    def numeric_value(frame, preference, column):
        """Function numeric_value."""
        if preference == "ram_gb":
            if isinstance(frame, pd.Series):
                return parse_ram_gb(frame[column])
            return frame[column].map(parse_ram_gb)
        return pd.to_numeric(frame[column], errors="coerce")

    # Score each catalog phone using only the preferences the visitor supplied.
    for _, phone in df.iterrows():
        scores = []
        exact = bool(preferences)
        for preference, column in numeric_columns.items():
            target = preferences.get(preference)
            if target is None:
                continue
            value = (
                float(phone["_price_usd"])
                if column == "_price_usd"
                else numeric_value(phone, preference, column)
            )
            target = float(target)
            if preference == "max_price":
                difference = max(0.0, value - target)
            elif preference == "min_price":
                difference = max(0.0, target - value)
            else:
                difference = abs(float(value) - target) if pd.notna(value) else float("inf")
                exact = exact and difference < 1e-8
            if preference in {"min_price", "max_price"}:
                exact = exact and difference == 0

            reference_values = numeric_value(reference, preference, column).dropna()
            feature_range = (
                float(reference_values.max() - reference_values.min())
                if not reference_values.empty
                else 0.0
            )
            scale = max(feature_range * 0.25, abs(target) * 0.1, 1.0)
            scores.append(max(0.0, 1.0 - difference / scale))

        for preference, column in text_columns.items():
            target = preferences.get(preference)
            if target is None:
                continue
            target_text = str(target).strip().casefold()
            value = "" if pd.isna(phone[column]) else str(phone[column]).strip()
            normalized_value = value.casefold()
            if target_text == normalized_value:
                score = 1.0
            elif target_text in normalized_value or normalized_value in target_text:
                score = 0.85
            else:
                score = SequenceMatcher(None, target_text, normalized_value).ratio()
            exact = exact and score == 1.0
            scores.append(score)

        for preference, column in sensor_columns.items():
            target = preferences.get(preference)
            if target is None:
                continue
            score = 1.0 if str(phone[column]).casefold() == str(target).casefold() else 0.0
            exact = exact and score == 1.0
            scores.append(score)

        scored.append(
            {
                **phone.to_dict(),
                "_exact_match": exact,
                "_match_score": round(sum(scores) / len(scores) * 100, 1)
                if scores
                else 100.0,
            }
        )

    ranked = pd.DataFrame(scored)
    if not preferences and sort == "price_asc":
        return ranked.sort_values(["_price_usd", "Model"], ascending=[True, True], kind="stable")
    if not preferences and sort == "price_desc":
        return ranked.sort_values(["_price_usd", "Model"], ascending=[False, True], kind="stable")
    if not preferences:
        return ranked.sort_values(
            "Model",
            key=lambda values: values.astype(str).str.casefold(),
            kind="stable",
        )
    return ranked.sort_values(
        ["_exact_match", "_match_score", "_price_usd", "Model"],
        ascending=[False, False, sort != "price_desc", True],
        key=lambda values: values.astype(str).str.casefold()
        if values.name == "Model"
        else values,
        kind="stable",
    )


@app.post("/phones/recommendations")
def recommend_phones(preferences: PhoneRecommendationInput):
    """Function recommend_phones."""
    preference_data = preferences.model_dump()
    preference_values = {
        key: value
        for key, value in preference_data.items()
        if key not in {"offset", "limit"} and value is not None
    }
    if not preference_values and preferences.max_price is None:
        raise HTTPException(
            status_code=422,
            detail="Provide at least one budget or phone preference.",
        )

    candidates = df
    if preferences.max_price is not None:
        candidates = candidates[candidates["_price_usd"] <= preferences.max_price]
    if preferences.model:
        candidates = candidates[
            candidates["Model"].map(
                lambda candidate: fuzzy_text_match(candidate, preferences.model)
            )
        ]

    scored_items = []
    for _, phone in candidates.iterrows():
        input_data = build_model_features(phone)
        for preference, column in (
            ("has_fingerprint", "Has_Fingerprint"),
            ("has_face_unlock", "Has_Face_Unlock"),
        ):
            selected_value = preference_data.get(preference)
            if selected_value is not None:
                input_data.loc[
                    :, column
                ] = 1 if selected_value == "Yes" else 0
        (
            prediction,
            confidence,
            probabilities,
        ) = recommendation_decision(input_data)
        recommended_probability = float(
            probabilities[list(model.classes_).index("Recommended")] * 100
        )
        match_score = calculate_preference_match(phone, preference_values)
        recommended = prediction == "Recommended"
        recommendation_score = round(recommended_probability, 1)
        scored_items.append(
            {
                **phone_public_record(phone),
                "recommended": recommended,
                "recommendation_score": recommendation_score,
                "match_score": match_score,
                "predicted_label": prediction,
                "random_forest_prediction": prediction,
                "confidence": round(confidence, 2),
                "recommendation_probability": round(recommended_probability, 2),
            }
        )

    scored_items.sort(
        key=lambda item: (
            not item["recommended"],
            -item["recommendation_score"],
            -item["match_score"],
            item["price_usd"],
            item["model"].casefold(),
        )
    )
    total = len(scored_items)
    page = scored_items[preferences.offset : preferences.offset + preferences.limit]
    return {
        "items": page,
        "total": total,
        "offset": preferences.offset,
        "limit": preferences.limit,
    }


@app.post("/phones/{phone_id}/recommendation")
def recommend_phone(phone_id: int, preferences: PhoneRecommendationInput):
    """Function recommend_phone."""
    phone_rows = df[df["Phone_ID"].astype(str) == str(phone_id)]
    if phone_rows.empty:
        raise HTTPException(status_code=404, detail="Phone not found.")

    phone = phone_rows.iloc[0]
    preference_values = {
        key: value
        for key, value in preferences.model_dump().items()
        if key not in {"offset", "limit"} and value is not None
    }
    (
        prediction,
        confidence,
        probabilities,
    ) = recommendation_decision(build_model_features(phone))
    recommended_probability = float(
        probabilities[list(model.classes_).index("Recommended")] * 100
    )
    match_score = calculate_preference_match(phone, preference_values)
    recommended = prediction == "Recommended"
    return {
        **phone_public_record(phone),
        "recommended": recommended,
        "label": "Recommended" if recommended else "Not Recommended",
        "recommendation_score": round(recommended_probability, 1),
        "match_score": match_score,
        "predicted_label": prediction,
        "random_forest_prediction": prediction,
        "confidence": round(confidence, 2),
        "recommendation_probability": round(recommended_probability, 2),
    }


@app.post("/phones/predict-new")
def predict_new_phone(phone_input: NewPhonePredictionInput):
    """Validate a new phone, predict it, apply the price rule, and explain it."""
    input_values = phone_input.model_dump()
    consistency_error = prediction_input_consistency_error(input_values)
    if consistency_error:
        raise HTTPException(status_code=422, detail=consistency_error)
    required_text_fields = (
        "model",
        "processor",
        "operating_system",
        "network_connectivity",
    )
    if any(not str(input_values[field]).strip() for field in required_text_fields):
        raise HTTPException(
            status_code=422,
            detail="All phone description fields must contain non-blank values.",
        )
    candidate = {
        "Model": input_values["model"].strip(),
        "Brand": input_values["brand"].strip(),
        "Series_Tier": input_values["series_tier"],
        "Price_USD": input_values["price_usd"],
        "Processor": input_values["processor"].strip(),
        "RAM_GB": input_values["ram_gb"],
        "Storage_GB": input_values["storage_gb"],
        "Battery_mAh": input_values["battery_mah"],
        "Display_Spec": input_values["display_spec"].strip(),
        "Refresh_Rate_Hz": input_values["refresh_rate_hz"],
        "Camera_Spec": input_values["camera_spec"].strip(),
        "OperatingSystem": input_values["operating_system"].strip(),
        "Network_Connectivity": input_values["network_connectivity"].strip(),
        "Has_Fingerprint": 1 if input_values["has_fingerprint"] == "Yes" else 0,
        "Has_Face_Unlock": 1 if input_values["has_face_unlock"] == "Yes" else 0,
    }
    candidate_frame = pd.DataFrame([candidate])
    candidate_features = build_model_features(candidate_frame)
    (
        random_forest_prediction,
        _,
        probabilities,
    ) = recommendation_decision(candidate_features)
    random_forest_probabilities = np.asarray(probabilities, dtype=float).copy()
    price_benchmark, price_benchmark_source = catalog_price_benchmark(input_values)
    probabilities = adjust_recommendation_probabilities_for_price(
        probabilities, price_benchmark, input_values["price_usd"]
    )
    prediction = str(model.classes_[int(probabilities.argmax())])
    confidence = float(probabilities.max() * 100)
    shap_contributions, explanation_base_probability = (
        recommended_shap_contributions(candidate_features)
    )
    price_penalty_ratio = min(
        1.0, price_benchmark / float(input_values["price_usd"])
    )
    # Attribute the post-prediction price multiplier to the price feature.
    shap_contributions = {
        feature: contribution * price_penalty_ratio
        for feature, contribution in shap_contributions.items()
    }
    shap_contributions["Price_USD"] += (
        price_penalty_ratio - 1
    ) * explanation_base_probability

    factors = []
    for feature in MODEL_FEATURE_COLUMNS:
        value = candidate_features.iloc[0][feature]
        if feature in {"Has_Fingerprint", "Has_Face_Unlock"}:
            value = "Yes" if float(value) == 1 else "No"
        factors.append(
            {
                "feature": feature,
                "value": format_explanation_value(value),
                "importance_percentage": model_feature_importance_by_name[
                    feature
                ],
                "shap_contribution_percentage_points": round(
                    shap_contributions[feature] * 100, 2
                ),
                "price_adjustment_included": (
                    feature == "Price_USD" and price_penalty_ratio < 1
                ),
            }
        )
    factors.sort(
        key=lambda factor: abs(factor["shap_contribution_percentage_points"]),
        reverse=True,
    )
    return {
        "recommendation": prediction,
        "recommended": prediction == "Recommended",
        "confidence": round(confidence, 2),
        "random_forest_class_probabilities": {
            str(label): round(float(probability) * 100, 2)
            for label, probability in zip(model.classes_, random_forest_probabilities)
        },
        "price_benchmark_usd": round(price_benchmark, 2),
        "price_benchmark_source": price_benchmark_source,
        "price_penalty_ratio": round(price_penalty_ratio, 4),
        "explanation_base_recommended_probability": round(
            explanation_base_probability * 100, 2
        ),
        "random_forest_prediction": random_forest_prediction,
        "class_probabilities": {
            str(label): round(float(probability) * 100, 2)
            for label, probability in zip(model.classes_, probabilities)
        },
        "explanation_factors": factors,
    }


def calculate_preference_match(phone, preferences):
    """Function calculate_preference_match."""
    numeric_preferences = {
        "ram_gb": "RAM",
        "storage_gb": "Storage_GB",
        "battery_mah": "Battery_mAh",
        "refresh_rate_hz": "Refresh_Rate_Hz",
        "max_price": "_price_usd",
    }
    text_preferences = {
        "model": "Model",
        "processor": "Processor",
        "operating_system": "OperatingSystem",
        "specification": "Specification",
        "display_spec": "Display_Spec",
        "camera_spec": "Camera_Spec",
    }
    scores = []
    for preference, column in numeric_preferences.items():
        target = preferences.get(preference)
        value = (
            parse_ram_gb(phone[column])
            if column == "RAM"
            else float(phone[column])
            if column == "_price_usd"
            else pd.to_numeric(phone[column], errors="coerce")
        )
        if target is None or pd.isna(value):
            continue
        if preference == "max_price":
            scores.append(1.0 if float(value) <= float(target) else 0.0)
            continue
        catalog_values = (
            pd.concat([df[column], training_df[column]], ignore_index=True)
            .map(parse_ram_gb)
            .dropna()
            if column == "RAM"
            else pd.to_numeric(
                pd.concat([df[column], training_df[column]], ignore_index=True),
                errors="coerce",
            ).dropna()
        )
        feature_range = float(catalog_values.max() - catalog_values.min())
        scale = max(feature_range * 0.25, abs(float(target)) * 0.1, 1)
        scores.append(max(0, 1 - abs(float(value) - float(target)) / scale))
    for preference, column in text_preferences.items():
        target = str(preferences.get(preference, "")).strip().casefold()
        value = str(phone[column]).strip().casefold()
        if not target:
            continue
        scores.append(
            1.0
            if target in value or value in target
            else SequenceMatcher(None, target, value).ratio()
        )
    for preference, column in (
        ("has_fingerprint", "Has_Fingerprint"),
        ("has_face_unlock", "Has_Face_Unlock"),
    ):
        target = preferences.get(preference)
        if target is not None:
            scores.append(
                1.0
                if str(phone[column]).strip().casefold()
                == str(target).strip().casefold()
                else 0.0
            )
    return round(sum(scores) / len(scores) * 100, 1) if scores else 100.0
def fuzzy_text_match(candidate, query):
    """Function fuzzy_text_match."""
    normalized_candidate = unicodedata.normalize("NFKD", str(candidate)).encode(
        "ascii", "ignore"
    ).decode("ascii").casefold()
    normalized_query = unicodedata.normalize("NFKD", str(query)).encode(
        "ascii", "ignore"
    ).decode("ascii").casefold()
    candidate_tokens = re.findall(r"[a-z0-9]+", normalized_candidate)
    query_tokens = re.findall(r"[a-z0-9]+", normalized_query)
    if not query_tokens:
        return True
    if " ".join(query_tokens) in " ".join(candidate_tokens):
        return True
    for query_token in query_tokens:
        if len(query_token) < 3:
            if query_token not in candidate_tokens:
                return False
            continue
        if not any(
            SequenceMatcher(None, query_token, candidate_token).ratio()
            >= TEXT_SEARCH_THRESHOLD
            for candidate_token in candidate_tokens
        ):
            return False
    return True


def pdf_text(value):
    """Function pdf_text."""
    normalized = unicodedata.normalize("NFKD", str(value)).encode("ascii", "ignore").decode("ascii")
    return normalized.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def build_phone_pdf(phones):
    """Build a downloadable PDF in memory without writing a report file."""
    excluded_columns = {
        "US_MSRP_USD",
        "US_MSRP_SOURCE_URL",
        "US_MSRP_UPDATED_AT",
    }
    hardware_columns = {
        "Processor",
        "OperatingSystem",
        "RAM",
        "Storage_GB",
        "Battery_mAh",
        "Display_Spec",
        "Refresh_Rate_Hz",
        "Camera_Spec",
    }
    internal_columns = {
        LABEL_COLUMN,
        SOURCE_LABEL_COLUMN,
    }
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    ]
    page_object_numbers = []

    phone_pages = []
    for _, phone in phones.iterrows():
        section_rows = []
        for column in phones.columns:
            if (
                column.startswith("_")
                or column in excluded_columns
                or column in internal_columns
                or column in {"Model", "Price_USD"}
            ):
                continue
            value = phone[column]
            if phones[column].isna().all() or phones[column].astype(str).str.strip().eq("").all():
                continue
            value = "Not listed" if pd.isna(value) or not str(value).strip() else str(value)
            section = (
                "Hardware"
                if column in hardware_columns
                else "Catalog details"
                if column in {"Phone_ID", "Rating"}
                else "Features and media"
            )
            wrapped_value = textwrap.wrap(
                value, width=64, break_long_words=True, break_on_hyphens=True
            ) or [""]
            section_rows.append(
                (section, column.replace("_", " "), wrapped_value, 14 + 9 * len(wrapped_value))
            )
        section_order = {"Catalog details": 0, "Hardware": 1, "Features and media": 2}
        section_rows.sort(key=lambda row: (section_order[row[0]], row[1].casefold()))
        pages = []
        page_rows = []
        y_position = 710
        current_section = None
        for section, label, wrapped_value, row_height in section_rows:
            section_height = 17 if section != current_section else 0
            if page_rows and y_position - section_height - row_height < 82:
                pages.append(page_rows)
                page_rows = []
                y_position = 710
                current_section = None
                section_height = 17
            page_rows.append((section, label, wrapped_value, row_height))
            y_position -= section_height + row_height
            current_section = section
        if page_rows or not pages:
            pages.append(page_rows)
        price_value = pd.to_numeric(
            phone.get("_price_usd", phone.get("Price_USD")),
            errors="coerce",
        )
        price_label = f"${price_value:,.2f}" if pd.notna(price_value) else "Price not listed"
        phone_pages.extend(
            (phone["Model"], price_label, page_rows, page_index > 0)
            for page_index, page_rows in enumerate(pages)
        )

    if not phone_pages:
        phone_pages.append(("No phones match the selected filters.", "Not listed", [], False))

    for page_index, (model_name, price, page_rows, continuation) in enumerate(phone_pages, start=1):
        page_object = len(objects) + 1
        content_object = page_object + 1
        page_object_numbers.append(page_object)
        objects.append(
            (
                f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
                f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {content_object} 0 R >>"
            ).encode("ascii")
        )
        heading = f"{model_name} (continued)" if continuation else str(model_name)
        commands = [
            "q 0.08 0.24 0.20 rg 0 744 595 98 re f Q",
            "q 0.31 0.70 0.48 rg 42 824 34 3 re f Q",
            f"BT /F2 10 Tf 42 802 Td ({pdf_text('MELA  |  SMARTPHONE REPORT')}) Tj ET",
            f"BT /F2 17 Tf 42 777 Td ({pdf_text(str(heading)[:62])}) Tj ET",
            f"BT /F2 19 Tf 42 752 Td ({pdf_text(price)}) Tj ET",
            f"BT /F1 8 Tf 475 756 Td ({pdf_text('USD PRICE')}) Tj ET",
            "q 0.94 0.97 0.95 rg 34 70 527 654 re f Q",
        ]
        y_position = 712
        current_section = None
        for section, label, wrapped_value, row_height in page_rows:
            if section != current_section:
                commands.append(f"BT /F2 9 Tf 48 {y_position} Td ({pdf_text(section.upper())}) Tj ET")
                y_position -= 17
                current_section = section
            fill = "0.91 0.95 0.92" if int(y_position) % 2 else "1 1 1"
            commands.append(f"q {fill} rg 44 {y_position - row_height + 5} 507 {row_height} re f Q")
            commands.append(f"BT /F2 7.5 Tf 53 {y_position - 8} Td ({pdf_text(label[:27])}) Tj ET")
            for line_index, line in enumerate(wrapped_value):
                commands.append(
                    f"BT /F1 7.5 Tf 190 {y_position - 8 - line_index * 9} Td ({pdf_text(line)}) Tj ET"
                )
            y_position -= row_height
        commands.extend(
            [
                "q 0.80 0.87 0.82 RG 42 40 511 0.7 re S Q",
                f"BT /F1 8 Tf 42 25 Td ({pdf_text(f'Mela Smartphone Finder  |  Page {page_index} of {len(phone_pages)}')}) Tj ET",
            ]
        )
        content = "\n".join(commands).encode("ascii")
        objects.append(
            b"<< /Length " + str(len(content)).encode("ascii") + b" >>\nstream\n"
            + content + b"\nendstream"
        )
    objects[1] = (
        f"<< /Type /Pages /Kids [{' '.join(f'{number} 0 R' for number in page_object_numbers)}] "
        f"/Count {len(page_object_numbers)} >>"
    ).encode("ascii")

    output = io.BytesIO()
    output.write(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for object_number, content in enumerate(objects, start=1):
        offsets.append(output.tell())
        output.write(f"{object_number} 0 obj\n".encode("ascii"))
        output.write(content)
        output.write(b"\nendobj\n")
    xref_offset = output.tell()
    output.write(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    output.write(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        output.write(f"{offset:010d} 00000 n \n".encode("ascii"))
    output.write(
        (
            f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_offset}\n%%EOF\n"
        ).encode("ascii")
    )
    return output.getvalue()


@app.get("/phones/export/pdf")
def export_phone_pdf(
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    ram_gb: Optional[int] = None,
    storage_gb: Optional[int] = None,
    battery_mah: Optional[int] = None,
    refresh_rate_hz: Optional[int] = None,
    display_spec: Optional[str] = None,
    camera_spec: Optional[str] = None,
    model: Optional[str] = None,
    processor: Optional[str] = None,
    operating_system: Optional[str] = None,
    specification: Optional[str] = None,
    has_fingerprint: Optional[Literal["Yes", "No", "Not listed"]] = None,
    has_face_unlock: Optional[Literal["Yes", "No", "Not listed"]] = None,
    sort: Literal["model", "price_asc", "price_desc"] = "model",
):
    """Function export_phone_pdf."""
    phones = rank_phone_matches(
        {
            key: value
            for key, value in {
                "min_price": min_price,
                "max_price": max_price,
                "ram_gb": ram_gb,
                "storage_gb": storage_gb,
                "battery_mah": battery_mah,
                "refresh_rate_hz": refresh_rate_hz,
                "display_spec": display_spec,
                "camera_spec": camera_spec,
                "model": model,
                "processor": processor,
                "operating_system": operating_system,
                "specification": specification,
                "has_fingerprint": has_fingerprint,
                "has_face_unlock": has_face_unlock,
            }.items()
            if value is not None
        },
        sort,
    )
    return Response(
        content=build_phone_pdf(phones),
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="mela-smartphone-catalog.pdf"'},
    )


@app.get("/phones/{phone_id}/pdf")
def export_single_phone_pdf(phone_id: int):
    """Function export_single_phone_pdf."""
    phone = df
    phone = phone[phone["Phone_ID"].astype(str) == str(phone_id)]
    if phone.empty:
        raise HTTPException(status_code=404, detail="Phone not found.")
    model_name = str(phone.iloc[0]["Model"])
    filename = re.sub(r"[^A-Za-z0-9._-]+", "-", model_name).strip("-") or "smartphone"
    return Response(
        content=build_phone_pdf(phone),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}.pdf"'},
    )


@app.post("/phones/search-interest")
def record_phone_search_interest(data: PhoneSearchInterest):
    """Function record_phone_search_interest."""
    filters = data.model_dump()
    if not any(value is not None and value != "" for value in filters.values()):
        return {"recorded": 0}
    matches = rank_phone_matches(filters).head(24)
    with get_popularity_connection() as connection:
        connection.executemany(
            """
            INSERT INTO phone_search_interest (phone_id, search_count)
            VALUES (?, 1)
            ON CONFLICT(phone_id) DO UPDATE SET search_count = search_count + 1
            """,
            ((int(phone_id),) for phone_id in matches["Phone_ID"]),
        )
    return {"recorded": len(matches)}


@app.get("/phones/popular")
def get_popular_phones(limit: int = Query(default=6, ge=1, le=20)):
    """Function get_popular_phones."""
    with get_popularity_connection() as connection:
        popularity = connection.execute(
            """
            SELECT phone_id, search_count
            FROM phone_search_interest
            WHERE search_count > 0
            ORDER BY search_count DESC, phone_id ASC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
    if not popularity:
        return {"items": []}
    popular_by_id = {int(row[0]): int(row[1]) for row in popularity}
    phones = df
    phones = phones[phones["Phone_ID"].astype(int).isin(popular_by_id)]
    phones = phones.assign(
        _search_count=phones["Phone_ID"].astype(int).map(popular_by_id)
    ).sort_values(["_search_count", "Model"], ascending=[False, True], kind="stable")
    items = []
    for _, phone in phones.iterrows():
        probabilities = model.predict_proba(build_model_features(phone))[0]
        recommendation_score = float(
            probabilities[list(model.classes_).index("Recommended")] * 100
        )
        items.append(
            {
                "phone_id": int(phone["Phone_ID"]),
                "model": phone["Model"],
                "price_usd": float(phone["_price_usd"]),
                "search_count": int(phone["_search_count"]),
                "recommendation_score": round(recommendation_score, 1),
            }
        )
    items.sort(
        key=lambda item: (
            -item["recommendation_score"],
            -item["search_count"],
            item["model"].casefold(),
        )
    )
    return {"items": items}


def admin_account_configured():
    """Check whether the one allowed first-admin account has been created."""
    with get_auth_connection() as connection:
        return connection.execute("SELECT 1 FROM admin_account WHERE id = 1").fetchone() is not None


@app.get("/admin/status")
def get_admin_status():
    """Function get_admin_status."""
    return {"configured": admin_account_configured()}


@app.post("/admin/signup", status_code=201)
def admin_signup(data: AdminSignup):
    """Create the first admin only; this route does not reset existing accounts."""
    if not valid_email(data.email):
        raise HTTPException(status_code=422, detail="Enter a valid email address.")
    salt = secrets.token_bytes(16)
    password_hash = hash_admin_password(data.password, salt)
    try:
        with get_auth_connection() as connection:
            connection.execute("BEGIN IMMEDIATE")
            if connection.execute("SELECT 1 FROM admin_account WHERE id = 1").fetchone():
                raise HTTPException(status_code=409, detail="The admin account has already been created.")
            connection.execute(
                """INSERT INTO admin_account
                (id, full_name, email, password_salt, password_hash, created_at)
                VALUES (1, ?, ?, ?, ?, ?)""",
                (data.full_name.strip(), data.email.strip().lower(), salt, password_hash, int(time.time())),
            )
    except sqlite3.IntegrityError as error:
        raise HTTPException(status_code=409, detail="An admin account with that email already exists.") from error
    return {"created": True, "message": "Admin account created. Sign in to continue."}


@app.post("/admin/login")
def admin_login(data: AdminLogin):
    """Function admin_login."""
    if not valid_email(data.email):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    with get_auth_connection() as connection:
        account = connection.execute(
            "SELECT password_salt, password_hash FROM admin_account WHERE id = 1 AND email = ?",
            (data.email.strip().lower(),),
        ).fetchone()
        if not account or not hmac.compare_digest(
            hash_admin_password(data.password, account["password_salt"]),
            account["password_hash"],
        ):
            raise HTTPException(status_code=401, detail="Invalid email or password.")
        token = create_admin_session(connection)
    return {"access_token": token, "token_type": "bearer", "expires_in": SESSION_TTL_SECONDS}


@app.post("/admin/logout")
def admin_logout(_: None = Depends(require_admin), x_admin_token: Optional[str] = Header(default=None)):
    """Function admin_logout."""
    if x_admin_token:
        token_hash = hashlib.sha256(x_admin_token.encode("utf-8")).hexdigest()
        with get_auth_connection() as connection:
            connection.execute("DELETE FROM admin_sessions WHERE token_hash = ?", (token_hash,))
    return {"logged_out": True}


@app.get("/admin/phones")
def list_admin_phones(_: None = Depends(require_admin)):
    """Function list_admin_phones."""
    phones = df.assign(
        _model_sort=df["Model"].astype(str).str.casefold()
    ).sort_values("_model_sort", kind="stable")
    return {
        "items": [
            {
                "phone_id": int(phone["Phone_ID"]),
                "model": phone["Model"],
            }
            for _, phone in phones.iterrows()
        ]
    }


@app.get("/admin/phones/{phone_id}")
def get_admin_phone(phone_id: int, _: None = Depends(require_admin)):
    """Function get_admin_phone."""
    matches = df[df["Phone_ID"].astype(str) == str(phone_id)]
    if matches.empty:
        raise HTTPException(status_code=404, detail="Phone not found.")
    return admin_phone_record(matches.iloc[0])


def ensure_catalog_model_is_independent(model_name, excluded_phone_id=None):
    """Function ensure_catalog_model_is_independent."""
    normalized_name = normalized_model_group(model_name)
    existing = df

    if excluded_phone_id is not None:
        existing = existing[
            existing["Phone_ID"].astype(str) != str(excluded_phone_id)
        ]

    if normalized_name in set(existing["Model"].map(normalized_model_group)):
        raise HTTPException(
            status_code=409,
            detail="A phone with this model name already exists in the catalog.",
        )


@app.post("/admin/phones", status_code=201)
def create_admin_phone(
    data: AdminPhoneInput,
    _: None = Depends(require_admin),
):
    """Function create_admin_phone."""
    ensure_catalog_model_is_independent(data.model)

    phone_id = int(pd.to_numeric(df["Phone_ID"], errors="coerce").max()) + 1
    row = {column: "" for column in df.columns if not column.startswith("_")}
    row["Rating"] = np.nan
    row = apply_admin_phone(row, data.model_dump(), phone_id)

    row[LABEL_COLUMN] = recommendation_decision(
        build_model_features(pd.DataFrame([row]))
    )[0]
    row[SOURCE_LABEL_COLUMN] = int(row[LABEL_COLUMN] == "Recommended")

    updated_df = pd.concat([df, pd.DataFrame([row])], ignore_index=True)
    save_admin_dataset(updated_df)

    return admin_phone_record(
        df[df["Phone_ID"].astype(str) == str(phone_id)].iloc[0]
    )


@app.put("/admin/phones/{phone_id}")
def update_admin_phone(
    phone_id: int,
    data: AdminPhoneInput,
    _: None = Depends(require_admin),
):
    """Function update_admin_phone."""
    matches = df.index[df["Phone_ID"].astype(str) == str(phone_id)]
    if len(matches) == 0:
        raise HTTPException(status_code=404, detail="Phone not found.")

    updated_df = df.copy()
    index = matches[0]

    original = updated_df.loc[index].drop(
        labels=["_price_inr", "_price_usd"],
        errors="ignore"
    ).to_dict()

    values = data.model_dump()
    ensure_catalog_model_is_independent(data.model, phone_id)

    updated_row = apply_admin_phone(original, values, phone_id)

    updated_row[LABEL_COLUMN] = recommendation_decision(
        build_model_features(pd.DataFrame([updated_row]))
    )[0]

    updated_row[SOURCE_LABEL_COLUMN] = int(
        updated_row[LABEL_COLUMN] == "Recommended"
    )

    for column in ("_price_inr", "_price_usd"):
        if column in updated_df.columns:
            updated_row[column] = updated_df.at[index, column]

    updated_df = pd.concat(
        [
            updated_df.drop(index=index),
            pd.DataFrame([updated_row], index=[index]),
        ]
    ).sort_index()

    save_admin_dataset(updated_df)
    with get_popularity_connection() as connection:
        connection.execute(
            "DELETE FROM phone_ratings WHERE phone_id = ?", (phone_id,)
        )
    return admin_phone_record(df.loc[index])


@app.delete("/admin/phones/{phone_id}")
def delete_admin_phone(phone_id: int, _: None = Depends(require_admin)):
    """Function delete_admin_phone."""
    updated_df = df[df["Phone_ID"].astype(str) != str(phone_id)].copy()

    if len(updated_df) == len(df):
        raise HTTPException(status_code=404, detail="Phone not found.")

    save_admin_dataset(updated_df.reset_index(drop=True))
    with get_popularity_connection() as connection:
        connection.execute(
            "DELETE FROM phone_ratings WHERE phone_id = ?", (phone_id,)
        )
        connection.execute(
            "DELETE FROM phone_search_interest WHERE phone_id = ?", (phone_id,)
        )
    return {"deleted": phone_id}
@app.get("/")
def home():
    """Function home."""
    return {"message": "Smartphone AI API is running successfully!"}
