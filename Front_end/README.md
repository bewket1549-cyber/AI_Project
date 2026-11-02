# Mela Smartphone Finder

## Run the application

Install the frontend dependencies and start the React app:

```powershell
cd Front_end
npm ci
npm start
```

The frontend uses `http://127.0.0.1:8000` for the backend by default. To use a different backend URL, set `REACT_APP_API_URL` before starting the frontend.

## Run the backend

From the repository root, start the FastAPI application:

```powershell
python -m uvicorn Back_end.main:app --reload
```

The API uses `Back_end/SmartphoneDataset_Catalog_Clean.csv` for the phone finder, trains from `Back_end/SmartphoneDataset_Training_Clean.csv`, and evaluates on `Back_end/SmartphoneDataset_Test.csv`. These are generated from `Back_end/Smartphone_Full_Dataset.csv`. Regenerate them from the repository root with `python Back_end/prepare_recommendation_datasets.py`. The preparation script makes a reproducible stratified 80/20 split: 2,400 training rows and 600 held-out test rows for the 3,000-row full dataset. The classifier uses 16 predictors; phone IDs, links, derived Series Tier Code, Market, Main Camera MP, and Display Size Inches are not predictors. Camera and display specifications are used as text features instead. The catalog retains IDs and media links for UI behavior, but they are never model features.

## Admin catalog

Open **Admin** on the welcome page or finder. The admin interface supports English and Amharic. The first admin visit allows one-time account creation with a name, email, and matching passwords of at least 8 characters. Create this account on a trusted local network before exposing the backend publicly: the first signup claims the single admin account. The account and salted password hash are stored in the ignored `Back_end/admin_auth.sqlite3` database; only the first signup succeeds. After signup, sign in to manage the catalog. Admin sessions expire after eight hours; the frontend keeps the session token in memory and the backend stores only its hash. Admins can add, update, and delete records; changes are saved to the catalog, but do not modify or retrain on the separate training data. The admin catalog is sorted alphabetically by model. Use HTTPS when exposing the backend beyond local development.

The welcome screen offers **Find my phone** to open the catalog finder and **Predict a new phone** to enter a phone's specifications and get a recommendation. Users can explore phones popular in searches even without entering a budget or specifications. Popularity stores only per-phone aggregate search counts in the ignored `Back_end/phone_popularity.sqlite3` database; it does not persist search queries, names, or IP addresses. Users can download filtered results or an individual phone's specification sheet as a PDF.

## Recommendation classification

The finder uses one unified search form. Budget, model, RAM, storage, processor, operating system, battery, display specification, camera specification, network, fingerprint, and face-unlock criteria can be combined. Rating is not a search filter: visitors can rate each matching phone, and the displayed rating is the average of its existing catalog value and submitted visitor ratings. Search suggestions are generated from the full selectable catalog. Exact matches are marked and ranked first; when none exist, the closest matches are ranked by attribute similarity. Text similarity is approximate and is not an NLP model. The lowest- and highest-price shortcuts sort the catalog by price.

The Random Forest uses 14 dataset predictors to predict the **Recommendation** target (`1` = Recommended, `0` = Not Recommended). Camera and display specification text is vectorized separately, categorical fields are one-hot encoded, and numeric fields are median-imputed. Phone model name and rating, Market, Main Camera MP, Display Size Inches, and the derived Series Tier Code are not predictors; the new-phone form does not collect a rating, so it is excluded rather than filled with an invented median. New-phone prices below the selected tier's minimum are rejected with a warning that the phone may be fake. Prices above that minimum remain scoreable, including prices above the usual tier range. The price adjustment benchmarks against the median price of up to five catalog phones with similar brand, tier, processor, operating system, RAM, storage, battery, display, refresh rate, camera, network, and unlock specifications. If there are no close catalog matches, the selected tier's usual maximum is used instead. When entered price exceeds the benchmark, the Recommended probability is multiplied by `benchmark / entered price` and the Not Recommended probability is increased to match, so the retained Recommended probability decreases as price rises above the benchmark. Clearly manufacturer-specific Apple A-series/Bionic and Google Tensor chipsets are checked against the selected brand; unsupported combinations are rejected rather than sent to the classifier. Confidence and class probabilities include this cost adjustment and are not a phone quality score. `/model/metrics` reports Random Forest split importance aggregated by original attribute; these relative weights show what the model used across training, not whether a value is good or bad. New-phone predictions compare each input with a typical training value and show the change in Recommended probability; a positive change raises the Recommended probability, while a negative change lowers it. They also report the fraction of training-set labels marked Recommended for matching attribute values (or the matching price band). These are historical dataset-label associations, not verified quality judgments, causal explanations, or user-preference weights. The model learns from dataset-provided labels, which may not be human-verified. The UI also explains the 200-tree Random Forest and preprocessing pipeline. The classifier is trained only from `SmartphoneDataset_Training_Clean.csv`. Held-out evaluation metrics use the same classifier decision and remain available through `/model/metrics`, evaluated using `SmartphoneDataset_Test.csv`.

Recommendation labels are dataset-provided and may not be human-verified judgments, so metrics measure agreement with those labels—not real-world user satisfaction. Treat model confidence as an estimate, not a guarantee. Admin-added and updated phones are labeled by the same Random Forest classifier; catalog changes do not retrain it or change the held-out evaluation data.

Phone IDs and the three link columns are retained for catalog/UI behavior but excluded from model features. The preparation script preserves all dataset predictor fields and the binary recommendation target in its training and test files.

### Resetting admin access

There is no password-reset form. To create a new admin account, stop the backend (Ctrl+C in its terminal), back up the auth database, then remove the database and its SQLite sidecar files. This resets admin credentials/sessions only; it does not change the phone catalog:

```powershell
$backupFolder = Join-Path $env:LOCALAPPDATA "Mela"
New-Item -ItemType Directory -Force -Path $backupFolder | Out-Null
Copy-Item .\Back_end\admin_auth.sqlite3 (Join-Path $backupFolder "admin_auth.sqlite3.bak")
Remove-Item .\Back_end\admin_auth.sqlite3
if (Test-Path .\Back_end\admin_auth.sqlite3-wal) { Remove-Item .\Back_end\admin_auth.sqlite3-wal }
if (Test-Path .\Back_end\admin_auth.sqlite3-shm) { Remove-Item .\Back_end\admin_auth.sqlite3-shm }
python -m uvicorn Back_end.main:app --reload
```

After restarting the frontend, open **Admin** and sign up again. Keep the backup private and remove it after confirming the new account works.

## Tests

Run the backend API route tests from the `AI_Project` directory:

```powershell
.\Back_end\.venv\Scripts\python.exe -m unittest discover -s Back_end\tests -v
```

The backend tests use temporary SQLite databases and a temporary catalog file; they do not change the app's stored catalog or database.

```powershell
cd Front_end
npm test -- --watchAll=false
```
