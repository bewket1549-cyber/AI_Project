# Mela Smartphone Finder

Mela is a bilingual (English and Amharic) web application for searching a smartphone catalog, receiving Random Forest recommendations, predicting recommendations for new phones, and managing the catalog.

## How the system works

```text
Browser (React) → FastAPI backend → CSV catalog / Random Forest / SQLite
                        ↓
                JSON or PDF response
```

- **Frontend:** React, Axios, and Create React App. `Front_end/src/App.js` coordinates the finder, while `PredictionPage.js`, `WelcomeScreen.js`, and `AdminPanel.js` provide focused screens.
- **Backend:** FastAPI serves catalog, recommendation, evaluation, administration, popularity, rating, and PDF endpoints.
- **Data:** CSV files hold the catalog and fixed training/test datasets. SQLite stores admin credentials/session hashes and per-phone rating/popularity aggregates.
- **Presentation guide:** See [AI_Project_Presentation_Walkthrough.md](../AI_Project_Presentation_Walkthrough.md) for a step-by-step explanation, examples, and a presentation outline.

## Run locally

Use two terminals from the repository root.

### 1. Start the backend

Install the Python dependencies in the environment you plan to use, then run:

```powershell
python -m pip install -r Back_end\requirements.txt
python -m uvicorn Back_end.main:app --reload
```

The backend listens at `http://127.0.0.1:8000`. Its default CSV inputs are:

- `Back_end\SmartphoneDataset_Catalog_Clean.csv` — finder catalog.
- `Back_end\SmartphoneDataset_Training_Clean.csv` — model training data.
- `Back_end\SmartphoneDataset_Test.csv` — held-out evaluation data.

The current dependency manifest is `Back_end\requirements.txt`.

### 2. Start the frontend

```powershell
cd Front_end
npm ci
npm start
```

The React app uses `http://127.0.0.1:8000` by default. Set `REACT_APP_API_URL` before starting the frontend to use another backend address.

## Recommendation model

`Back_end\recommendation_model.py` builds a scikit-learn `Pipeline`:

1. Numeric inputs are median-imputed.
2. Categorical inputs are imputed and one-hot encoded.
3. Camera and display descriptions are separately converted to word and two-word TF-IDF features; the vocabulary is capped at 20 camera terms and 2 display terms.
4. A 200-tree `RandomForestClassifier` predicts the dataset-provided `Recommendation` label (`1` = Recommended, `0` = Not Recommended).
5. SHAP computes local contributions for the entered phone from the transformed Random Forest features.

The model has **14 input fields**: brand, series tier, price, processor, RAM, storage, battery, display specification, refresh rate, camera specification, operating system, network connectivity, fingerprint, and face unlock. Phone ID, model name, rating, media links, and derived/source-only fields are not predictors.

The forest uses `max_features=0.05`, `min_samples_leaf=5`, and `max_depth=10`. Capping the text vocabularies reduces `Display_Spec`'s dominance while retaining it as a model input. On the checked-in data with the inspected scikit-learn runtime, fitted split importance measured `Display_Spec` at **1.82%**, `Network_Connectivity` at **20.09%**, `Price_USD` at **12.20%**, and `Series_Tier` at **16.42%**. All percentages are computed from the fitted forest, not manually redistributed. Retraining naturally changes the other shares too; fields with little predictive signal in the dataset can remain low. These relative split-importance values can vary with data or library versions and do not prove causation.

New-phone predictions use a separate price rule. If the entered price exceeds the median price of up to five sufficiently similar catalog phones, the model's Recommended probability is multiplied by `benchmark price / entered price`; the other class becomes the remainder. If no close catalog phones are found, the selected tier's configured typical maximum is used. Below-minimum tier prices are rejected with a warning. A price above the usual tier range is still accepted, subject to input bounds and the comparison benchmark.

### Prediction confidence and explanations

The prediction screen shows confidence and **all 14 feature contributions**. These are local SHAP contributions for that phone, not one-feature-at-a-time swaps against typical values. Changing an input reruns the classifier and recalculates the contributions using the complete set of entered values. Because the forest is nonlinear, other feature contributions can also change when one input changes.

The screen lists each feature's local contribution in probability percentage points and its global Random Forest importance percentage. These are different measures: global importance summarizes split usage across the fitted forest and does not determine the direction or size of one phone's contribution. The rounded contributions plus the displayed SHAP baseline approximately add to the final Recommended probability, including the separate price adjustment.

The displayed confidence is the larger final class probability after any new-phone price adjustment. It is not calibrated certainty, a quality score, or a guarantee. Dataset labels may not be independently verified. `GET /model/metrics` remains available for backend evaluation but its accuracy/precision are not shown on the prediction result.

## Dataset preparation

The source is `Back_end\Smartphone_Full_Dataset.csv`. Regenerate the catalog/training/test outputs from the repository root with:

```powershell
python Back_end\prepare_recommendation_datasets.py
```

The script validates the source, then creates a reproducible stratified 80/20 split using a fixed seed. The current files contain 3,000 catalog rows, 2,400 training rows, and 600 test rows. **This command overwrites the three generated CSV files.** Do not run it just to start or inspect the app.

## Catalog search and administration

The finder can combine budget, model, RAM, storage, processor, operating system, battery, display, refresh rate, camera, network, fingerprint, and face-unlock criteria. Exact matches rank first; otherwise approximate text/attribute similarity is used. Similarity is not an NLP model. A separate preference-match score should not be confused with the Random Forest probability.

The welcome page offers **Find my phone**, **Predict a new phone**, and **Admin**. The first admin visit may create the single admin account. Create it only on a trusted local network before exposing the service. Passwords are salted and hashed; sessions expire after eight hours, and the frontend keeps the session token in memory. Catalog changes are persisted to the catalog CSV but do not modify training/test data or retrain the model.

Ratings are stored as per-phone aggregates. Popularity stores per-phone search counts, not raw query text, names, or IP addresses. Users can export filtered results or one phone as a PDF.

For any non-local deployment, configure CORS to trusted origins, use HTTPS, protect the first-admin signup, and secure the host and database files. The current backend CORS configuration allows all origins and is intended for development.

## Tests

The backend tests in `Back_end\tests\test_api.py` act like sample visitors calling the API. They check the routes, valid and invalid requests, recommendations and their explanations, admin operations, ratings, popularity, and PDF downloads. This gives us a quick way to catch backend mistakes before a person tests every screen by hand. The test setup uses temporary paths for catalog and SQLite writes so test changes do not become normal app data.

Run backend API tests from the repository root:

```powershell
python -m unittest discover -s Back_end\tests -v
```

Run frontend tests with:

```powershell
cd Front_end
npm test -- --watchAll=false
```

The React tests mock Axios and do not require a live backend.

## Main project files

| File | Responsibility |
|---|---|
| `Back_end\main.py` | FastAPI routes, data loading, metrics, catalog operations, admin authentication, PDFs |
| `Back_end\recommendation_model.py` | Model feature schema, preprocessing, Random Forest, feature importance |
| `Back_end\prepare_recommendation_datasets.py` | Source validation and reproducible dataset split |
| `Back_end\tests\test_api.py` | Backend route and validation tests |
| `Front_end\src\App.js` | Finder state, search requests, results, ratings, downloads |
| `Front_end\src\PredictionPage.js` | New-phone form, confidence, and all 14 local SHAP contributions |
| `Front_end\src\AdminPanel.js` | Admin signup/sign-in and catalog editor |
| `Front_end\src\WelcomeScreen.js` | Welcome navigation |
