import re

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from sklearn.feature_extraction.text import TfidfVectorizer


LABEL_COLUMN = "Recommendation_Label"
SOURCE_LABEL_COLUMN = "Recommendation"
LINK_COLUMNS = (
    "Image_Search_URL",
    "Video_Search_URL",
    "GIF_Search_URL",
)
MODEL_FEATURE_COLUMNS = (
    "Brand",
    "Series_Tier",
    "Price_USD",
    "Processor",
    "RAM_GB",
    "Storage_GB",
    "Battery_mAh",
    "Display_Spec",
    "Refresh_Rate_Hz",
    "Camera_Spec",
    "OperatingSystem",
    "Network_Connectivity",
    "Has_Fingerprint",
    "Has_Face_Unlock",
)
MODEL_TEXT_FEATURES = ("Display_Spec", "Camera_Spec")
MODEL_NUMERIC_FEATURES = (
    "Price_USD",
    "RAM_GB",
    "Storage_GB",
    "Battery_mAh",
    "Refresh_Rate_Hz",
    "Has_Fingerprint",
    "Has_Face_Unlock",
)
MODEL_CATEGORICAL_FEATURES = (
    "Brand",
    "Series_Tier",
    "Processor",
    "OperatingSystem",
    "Network_Connectivity",
)


def parse_ram_gb(value):
    if isinstance(value, (int, float, np.integer, np.floating)):
        return float(value)
    match = re.search(r"(\d+(?:\.\d+)?)\s*GB\s*RAM", str(value), re.IGNORECASE)
    return float(match.group(1)) if match else np.nan


def normalized_model_group(value):
    model = str(value).strip()
    if re.search(r"\(\s*\d+(?:\.\d+)?\s*GB\b", model, re.IGNORECASE):
        model = model.split(" (", 1)[0]
    return re.sub(r"[^a-z0-9]+", " ", model.casefold()).strip()


def price_values(frame):
    price_column = "Price_USD" if "Price_USD" in frame else "Price"
    return pd.to_numeric(
        frame[price_column].astype(str).str.replace(r"[^0-9.]", "", regex=True),
        errors="coerce",
    )


def build_model_features(records):
    frame = (
        records.to_frame().T
        if isinstance(records, pd.Series)
        else records.copy()
    )
    missing_columns = set(MODEL_FEATURE_COLUMNS).difference(frame.columns)
    if missing_columns:
        raise ValueError(
            "Phone records are missing model feature columns: "
            f"{sorted(missing_columns)}"
        )
    features = frame.loc[:, MODEL_FEATURE_COLUMNS].copy()
    for column in MODEL_NUMERIC_FEATURES:
        if column in {"Has_Fingerprint", "Has_Face_Unlock"}:
            features[column] = features[column].map(
                {
                    "Yes": 1,
                    "No": 0,
                    "1": 1,
                    "1.0": 1,
                    "0": 0,
                    "0.0": 0,
                    "Not listed": np.nan,
                }
            ).fillna(features[column])
        features[column] = pd.to_numeric(features[column], errors="coerce")
    for column in MODEL_CATEGORICAL_FEATURES:
        features[column] = features[column].fillna("Not listed").astype(str)
    for column in MODEL_TEXT_FEATURES:
        features[column] = features[column].fillna("").astype(str)
    return features


def build_classifier(training):
    preprocessors = [
        ("numeric", SimpleImputer(strategy="median"), MODEL_NUMERIC_FEATURES),
        (
            "categorical",
            Pipeline(
                [
                    ("imputer", SimpleImputer(strategy="most_frequent")),
                    ("encoder", OneHotEncoder(handle_unknown="ignore")),
                ]
            ),
            MODEL_CATEGORICAL_FEATURES,
        ),
    ]
    preprocessors.extend(
        (
            f"{column.lower()}_text",
            TfidfVectorizer(
                lowercase=True,
                ngram_range=(1, 2),
                token_pattern=r"(?u)\b\w+\b",
                max_features=5000,
            ),
            column,
        )
        for column in MODEL_TEXT_FEATURES
    )
    classifier = Pipeline(
        [
            ("preprocessing", ColumnTransformer(preprocessors)),
            (
                "classifier",
                RandomForestClassifier(
                    n_estimators=200,
                    class_weight="balanced_subsample",
                    random_state=42,
                    max_features=0.75,
                ),
            ),
        ]
    )
    if SOURCE_LABEL_COLUMN in training:
        labels = pd.to_numeric(
            training[SOURCE_LABEL_COLUMN], errors="raise"
        ).map({0: "Not Recommended", 1: "Recommended"})
        if labels.isna().any():
            raise ValueError(
                f"{SOURCE_LABEL_COLUMN} values must be binary 0/1 labels."
            )
    elif LABEL_COLUMN in training:
        labels = training[LABEL_COLUMN].astype(str)
    else:
        raise ValueError(
            f"Training data must include {SOURCE_LABEL_COLUMN}."
        )
    classifier.fit(
        build_model_features(training),
        labels,
    )
    return classifier


def feature_importance_weights(classifier):
    preprocessor = classifier.named_steps["preprocessing"]
    forest = classifier.named_steps["classifier"]
    feature_names = preprocessor.get_feature_names_out()
    importances = forest.feature_importances_
    weights = {feature: 0.0 for feature in MODEL_FEATURE_COLUMNS}
    text_features_by_transformer = {
        f"{feature.lower()}_text": feature for feature in MODEL_TEXT_FEATURES
    }

    for transformed_name, importance in zip(feature_names, importances):
        transformer, transformed_feature = transformed_name.split("__", 1)
        if transformer == "numeric":
            feature = transformed_feature
        elif transformer == "categorical":
            matches = [
                candidate
                for candidate in MODEL_CATEGORICAL_FEATURES
                if transformed_feature.startswith(f"{candidate}_")
            ]
            if len(matches) != 1:
                raise ValueError(
                    "Could not map encoded model feature to its source column: "
                    f"{transformed_feature}"
                )
            feature = matches[0]
        else:
            feature = text_features_by_transformer.get(transformer)
            if feature is None:
                raise ValueError(
                    f"Unexpected transformed feature group: {transformer}"
                )
        weights[feature] += float(importance)

    total_importance = sum(weights.values())
    if total_importance <= 0:
        raise ValueError("The classifier has no measurable feature importance.")
    return [
        {
            "feature": feature,
            "importance_percentage": round(
                importance / total_importance * 100, 2
            ),
        }
        for feature, importance in sorted(
            weights.items(), key=lambda item: (-item[1], item[0])
        )
    ]
