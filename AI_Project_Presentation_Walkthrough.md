# Mela Smartphone Finder
## Presentation Walkthrough and Code Guide

This is a speaker-friendly guide in everyday English. It follows the order of a short presentation and explains the real project code with small excerpts.

**Important:** The source files include comments for important logic. Each code excerpt below names a source file and gives a line-number link to the relevant code. Excerpts are shortened for teaching; use the link to see the full function.

## Presentation order

1. Introduce the problem and the app.
2. Show how the browser, frontend, backend, and data work together.
3. Explain the datasets and the 14 model inputs.
4. Explain preprocessing and Random Forest with a simple example.
5. Explain the difference between global importance and local SHAP.
6. Walk through a new-phone prediction from form to result.
7. Describe catalog search and the other backend features.
8. Point out the main project files, tests, and limitations.
9. Finish with a short live demonstration.

---

## 1. Opening: what does Mela do?

### Suggested words to say

> Mela helps people find and compare smartphones. A visitor can search a phone catalog, see close matches, ask for a recommendation, or enter the details of a new phone that is not in the catalog. The app also supports English and Amharic, user ratings, popular-phone lists, PDF downloads, and an admin screen for catalog updates.

### One-sentence summary

> The React website sends phone details to a FastAPI backend. The backend searches catalog data or uses a trained Random Forest, then sends a result back to the website.

### Important distinction

The finder can show a **match score** for how closely a catalog phone matches the visitor's filters. That score is not the same as the Random Forest's recommendation probability.

---

## 2. Words to know

| Word | Simple meaning |
|---|---|
| **Frontend** | The part of the app the visitor sees and uses in the browser. |
| **Backend** | The server-side code that handles requests, data, and model predictions. |
| **API** | A set of URLs that lets the frontend ask the backend to do something. |
| **Route / endpoint** | One API URL, such as `/phones/predict-new`. |
| **Request** | Data the browser sends to an API endpoint. |
| **Response** | The result the backend sends back, usually as JSON. |
| **JSON** | A common text format for sending named values between programs. |
| **Dataset** | A collection of example phone records. |
| **Feature** | One piece of information used by a model, such as price or battery size. |
| **Label / target** | The answer the model learns to predict. Here it is Recommended or Not Recommended. |
| **Preprocessing** | Preparing input values so the model can work with them. |
| **Imputation** | Filling a missing value with a reasonable replacement, such as a median. |
| **One-hot encoding** | Turning a category such as a brand into yes/no columns the model can read. |
| **TF-IDF** | A way to turn words into numbers, giving more weight to useful words and less to common ones. |
| **Decision tree** | A set of question-and-answer steps that leads to a prediction. |
| **Random Forest** | A group of decision trees that combine their results. |
| **Probability** | The model's estimated share for a possible class. It is not a guarantee. |
| **Global feature importance** | A model-wide summary of how much a feature helped the forest make splits. |
| **Local SHAP contribution** | An estimate of how one input feature moves one phone's prediction up or down. |
| **Baseline** | The starting recommendation probability used by the SHAP explanation. |
| **Held-out test set** | Data kept separate from training so the model can be evaluated on examples it did not fit. |
| **SQLite** | A small database stored in a file on the backend computer. |

---

## 3. System architecture: follow the data

### Diagram to show

```text
Visitor
  |
  v
React frontend in the browser
  |  sends HTTP requests with Axios
  v
FastAPI backend in Back_end/main.py
  |-- catalog CSV: search, sort, details
  |-- training CSV: fit the Random Forest at startup
  |-- test CSV: evaluate the fitted model separately
  |-- SQLite files: admin sessions, ratings, popular-phone counts
  |
  v
JSON response or PDF bytes
  |
  v
React displays the result or downloads the PDF
```

### Suggested words to say

> The user works in the browser. React keeps track of the form and screen state. Axios sends the data to FastAPI. FastAPI checks the request, runs the right backend function, and sends a response. CSV files hold phone data, while SQLite files hold a few small records that need to persist, such as admin sessions and rating totals.

### What the tools do in this project

| Tool or library | What it is used for here |
|---|---|
| React | Builds the interactive screens and updates them when data changes. |
| Axios | Sends HTTP requests from React to the backend. |
| FastAPI | Defines the API routes and returns JSON or PDF responses. |
| Pydantic | Checks request fields, types, and allowed ranges. |
| pandas | Reads CSV files and works with phone data as tables. |
| NumPy | Helps with numeric operations and model output arrays. |
| scikit-learn | Builds the preprocessing pipeline, Random Forest, and evaluation results. |
| SHAP | Explains how input features contributed to one prediction. |
| SQLite | Stores admin credentials/session hashes and per-phone rating/popularity totals. |
| Uvicorn | Runs the FastAPI app as a web server. |
| Jest and React Testing Library | Test frontend behavior. |
| Python `unittest` and FastAPI `TestClient` | Test backend routes and validation. |

The backend dependencies are listed in [`Back_end/requirements.txt`](Back_end/requirements.txt). Frontend dependencies and commands are in [`Front_end/package.json`](Front_end/package.json).

---

## 4. Data: what the system learns from

The source dataset is [`Back_end/Smartphone_Full_Dataset.csv`](Back_end/Smartphone_Full_Dataset.csv). The prepared files currently contain:

- `SmartphoneDataset_Catalog_Clean.csv`: 3,000 catalog rows.
- `SmartphoneDataset_Training_Clean.csv`: 2,400 rows used to fit the model.
- `SmartphoneDataset_Test.csv`: 600 rows reserved for evaluation.

The training and test rows are separated by phone ID. The test data is not used to fit the classifier.

### The 14 model features

1. Brand
2. Series tier
3. Price in USD
4. Processor
5. RAM
6. Storage
7. Battery
8. Display specification
9. Refresh rate
10. Camera specification
11. Operating system
12. Network connectivity
13. Fingerprint sensor
14. Face unlock

The target is `Recommendation`: `1` means Recommended and `0` means Not Recommended.

The new-phone form also asks for the phone's model name. That name is useful for the screen and result record, but **it is not one of the 14 model features**. Phone ID, rating, and media links are also excluded from the prediction inputs.

### Dataset preparation code

The preparation logic is in [`Back_end/prepare_recommendation_datasets.py`](Back_end/prepare_recommendation_datasets.py). The split is made with a fixed seed and stratification:

**Source line:** [`split_training_test()`](Back_end/prepare_recommendation_datasets.py#L105)

```python
training, test = train_test_split(
    source,
    # Keep one fifth of the phones for a separate test.
    test_size=int(len(source) * 0.2),
    # Use the same split seed when the data and library stay the same.
    random_state=42,
    # Keep the two recommendation labels balanced in both groups.
    stratify=source[SOURCE_LABEL_COLUMN],
)
```

**How to explain it:**

- `test_size` sets aside 20% for the test set.
- `random_state=42` makes the split repeatable when the same data and library behavior are used.
- `stratify` tries to keep the share of Recommended and Not Recommended examples similar in both sets.
- The code also checks that the two sets do not share phone IDs.

The main functions in this dataset script are:

| Function | What it does |
|---|---|
| `clean_source()` | Checks the source columns and values, removes unused source-only fields, and stops if required data is invalid. |
| `split_training_test(source)` | Makes the reproducible, stratified training/test split and checks for ID overlap. |
| `write_datasets(training, test, catalog)` | Writes the catalog, training, and test CSV files through temporary files. |
| `prepare_datasets()` | Runs the cleaning, splitting, and writing steps in order. |

**Do not run the preparation script just to start the app.** It overwrites the derived CSV files.

---

## 5. The model: preprocessing and Random Forest

The main model code is in [`Back_end/recommendation_model.py`](Back_end/recommendation_model.py). Its job is to select the model inputs, prepare different kinds of values, and build the classifier.

### Why preprocessing is needed

The model cannot directly use every input in the way a person reads it:

1. Numeric values such as price and battery are converted to numbers. If numeric training data is missing, the median imputer can fill it.
2. Categories such as brand and operating system are filled if missing, then one-hot encoded.
3. Display and camera descriptions are turned into word and two-word-phrase features with TF-IDF.
4. The transformed values are passed into the forest.

### Code excerpt: one pipeline for training and prediction

This excerpt is from [`build_classifier()`](Back_end/recommendation_model.py#L129) in `Back_end/recommendation_model.py`. The preprocessing list starts at [line 132](Back_end/recommendation_model.py#L132):

```python
preprocessors = [
    # Fill missing number values with the middle value (the median).
    ("numeric", SimpleImputer(strategy="median"), MODEL_NUMERIC_FEATURES),
    (
        "categorical",
        Pipeline(
            [
                # Fill a missing category with the most common one.
                ("imputer", SimpleImputer(strategy="most_frequent")),
                # Turn categories into columns the model can read.
                ("encoder", OneHotEncoder(handle_unknown="ignore")),
            ]
        ),
        MODEL_CATEGORICAL_FEATURES,
    ),
]
```

**How to explain it:**

- Numeric fields use the median when a numeric value is missing.
- Categories use the most common value when one is missing.
- `OneHotEncoder` turns a category into a set of machine-readable yes/no columns.
- `handle_unknown="ignore"` allows a new category to be handled without crashing the encoder.
- A `Pipeline` keeps these preparation steps together with the model so training and prediction use the same transformations.

The text fields are given their own TF-IDF vectorizers. Their vocabulary limits are two display terms and twenty camera terms. This keeps those text groups from creating an unbounded number of transformed columns.

### Code excerpt: the forest settings

The classifier section in [`build_classifier()`](Back_end/recommendation_model.py#L129) looks like this. The forest itself begins at [line 164](Back_end/recommendation_model.py#L164):

```python
RandomForestClassifier(
    # Build many trees and combine their results.
    n_estimators=200,
    # Adjust for class balance while each tree is trained.
    class_weight="balanced_subsample",
    # Keep results repeatable for the same setup.
    random_state=42,
    # Limit how many transformed inputs are considered at a split.
    max_features=MODEL_MAX_FEATURES,
    # Do not let a leaf depend on fewer than five training rows.
    min_samples_leaf=MODEL_MIN_SAMPLES_LEAF,
    # Stop trees from growing too many levels.
    max_depth=MODEL_MAX_DEPTH,
)
```

The current settings are:

- `n_estimators=200`: build 200 decision trees.
- `class_weight="balanced_subsample"`: adjust class weights for each tree's training sample.
- `random_state=42`: make the model setup reproducible for the same data and library version.
- `max_features=0.05`: consider a limited subset of transformed features when choosing a split.
- `min_samples_leaf=5`: require at least five training examples in a leaf.
- `max_depth=10`: limit how many levels a tree can grow.

### Random Forest: a small example

This is a teaching example, **not the exact votes from the trained model**:

Imagine entering a complete phone record. Each tree sees the same phone features, but it has learned somewhat different questions from its training sample.

```text
Tree 1: Does the phone fit patterns linked to Recommended?       Yes
Tree 2: Do its price and tier fit learned examples?              Yes
Tree 3: Do its display and camera words fit learned examples?    No
Tree 4: Do its memory and network values fit learned examples?  Yes
Tree 5: Does the overall feature pattern fit?                    Yes

Toy vote: 4 trees say Recommended, 1 says Not Recommended.
```

The real project uses 200 trees, not five. The forest combines their results to estimate probabilities for both classes. The backend chooses the class with the larger probability. The example is simplified: real trees use learned split rules and the complete transformed feature data, not these exact written questions.

### Plain-language script

> A single decision tree can make a poor choice if it learns too much from a few examples. A Random Forest reduces reliance on one tree by building many trees with variation in the training examples and feature choices. The trees work together, and their combined result is the prediction.

### Main model helper functions

| Function or constant | What it does |
|---|---|
| `MODEL_FEATURE_COLUMNS` | Lists the 14 original inputs the model uses. |
| `MODEL_NUMERIC_FEATURES` | Lists values handled as numbers. |
| `MODEL_CATEGORICAL_FEATURES` | Lists category fields that are one-hot encoded. |
| `MODEL_TEXT_FEATURES` | Lists the display and camera description fields. |
| `parse_ram_gb(value)` | Reads a number from RAM strings such as `8 GB RAM`. |
| `normalized_model_group(value)` | Normalizes a phone model name for duplicate checks. |
| `price_values(frame)` | Reads price values as numeric data. |
| `build_model_features(records)` | Selects and cleans exactly the model input columns. |
| `build_classifier(training)` | Creates preprocessing and fits the 200-tree classifier. |
| `original_feature_for_transformed_name(name)` | Maps an encoded column or TF-IDF term back to its original input field. |
| `aggregate_feature_contributions(...)` | Adds transformed SHAP values back together by original feature. |
| `feature_importance_weights(classifier)` | Aggregates the forest's transformed-column importance by original feature and converts it to percentages. |

---

## 6. Global importance and local SHAP are different

This distinction is important when presenting the explanation screen.

### Global feature importance

Global importance summarizes how much the fitted forest used a feature group when making tree splits across the model. In this project, encoded columns are combined back into the original input field. For example, the one-hot columns for different brands are added into one `Brand` result.

It does **not** tell us that a feature is always good or bad. It also does not tell us how much that feature changed one particular phone's probability.

### Local SHAP contribution

Local SHAP explains one prediction. It estimates how each input moved this phone's Recommended probability up or down from a baseline. The backend groups SHAP values back to the original 14 inputs so the result screen can show all factors.

### Current measured global importance

On the current prepared data and model configuration, the observed global importance values were:

| Feature | Global importance |
|---|---:|
| Display specification | 1.82% |
| Network connectivity | 20.09% |
| Price | 12.20% |
| Series tier | 16.42% |

These are calculated from the fitted Random Forest. They are not hand-written weights. As percentages, they are shares of the model's total importance, so changing the training process can naturally change several shares. Results can vary with data and library versions. A feature can also have a very low share if the dataset gives the model little useful signal for it.

### Code excerpt: adding transformed feature values back to original fields

In [`Back_end/recommendation_model.py`](Back_end/recommendation_model.py), [`feature_importance_weights()`](Back_end/recommendation_model.py#L243) groups the forest's importances. The grouping loop starts at [line 252](Back_end/recommendation_model.py#L252):

```python
for transformed_name, importance in zip(feature_names, importances):
    # Find the original phone field behind this encoded column or text term.
    feature = original_feature_for_transformed_name(transformed_name)
    # Add its share to that original field's total.
    weights[feature] += float(importance)
```

**How to explain it:**

- A single original feature may turn into several transformed columns.
- The loop finds which original field each transformed column came from.
- It adds each small importance value to that original field's total.
- The function then turns those totals into percentages.

### Code excerpt: SHAP explainer setup

At startup, [`Back_end/main.py`](Back_end/main.py#L325) prepares a small background sample from training data and creates the Tree SHAP explainer:

```python
model_explainer = shap.TreeExplainer(
    model.named_steps["classifier"],
    # Use a small sample of training phones as the reference point.
    data=explanation_background,
    feature_perturbation="interventional",
    # Explain changes in probability, not an internal tree score.
    model_output="probability",
)
```

**How to explain it:**

- `TreeExplainer` is SHAP's explainer for tree-based models.
- `explanation_background` is a sample from the training data used as a reference.
- `model_output="probability"` means the explanation is about probability output.
- The backend later combines the transformed SHAP results into the original 14 feature names.

### What the result list means

Each displayed factor contains:

- the feature name and the entered value;
- its **local SHAP contribution** in probability percentage points;
- its **global importance** percentage;
- a direction: raises, lowers, or does not measurably change the Recommended probability.

The local contributions plus the displayed baseline approximately add up to the final Recommended probability. The page shows all 14 model factors. These are explanations of the model, not proof that a feature causes a phone to be good or bad.

**Suggested words to say:**

> Global importance is the model-wide view. SHAP is the explanation for this one phone. They answer different questions, so a feature can have high global importance but a small contribution for this phone, or the other way around.

---

## 7. Backend walkthrough: from request to prediction

The main backend file is [`Back_end/main.py`](Back_end/main.py). It defines the API, reads the CSV files, trains the model when the app starts, validates incoming data, and handles catalog, prediction, PDF, and admin work.

### Step 1: the backend loads and checks its data

At startup, `main.py` loads the catalog, training, and test CSV files. It checks that they have the expected columns and valid records. It also checks that training and test phone IDs do not overlap.

The app builds separate DataFrames for the catalog, training data, and test data. These are not interchangeable:

- the catalog is for browse and search features;
- the training set fits the model;
- the held-out test set checks the fitted model.

### Step 2: the model is fitted once at startup

After loading the data, `main.py` calls `build_classifier(training_df)`. It then calculates global importance and sets up the SHAP explainer. The same in-memory model is reused for later API requests; the model is not retrained for every visitor.

### Step 3: Pydantic checks the new-phone request

`NewPhonePredictionInput` defines the expected fields. It checks required text values, allowed series tiers, numeric bounds, and yes/no values before the endpoint runs.

If a value is invalid, FastAPI returns an error response instead of sending that bad value to the model. The backend also checks a few cross-field consistency rules, such as matching Apple chips to the Apple brand.

### Step 4: the endpoint builds model features

The new-phone endpoint converts the browser request into the backend column names, then calls `build_model_features()` to select and format the 14 inputs.

Here is the central part of the prediction flow in [`predict_new_phone()`](Back_end/main.py#L1369). The one-row DataFrame begins at [line 1403](Back_end/main.py#L1403):

```python
# Turn the one submitted phone into a table with one row.
candidate_frame = pd.DataFrame([candidate])
# Keep and prepare only the 14 fields used by the model.
candidate_features = build_model_features(candidate_frame)
(
    random_forest_prediction,
    _,
    probabilities,
) = recommendation_decision(candidate_features)
```

**How to explain it:**

- The browser's values are assembled into one phone record.
- A one-row DataFrame gives the model the same table shape it used during training.
- `build_model_features()` keeps the 14 supported predictors and prepares them.
- `recommendation_decision()` asks the forest for a class and probabilities.

### Step 5: the backend applies the separate price rule

The Random Forest first produces its raw probabilities. For a new phone, the backend finds a comparison price from similar catalog phones. If no close phones are available, it uses the configured typical maximum for that phone's series tier.

If the entered price is above the benchmark, the backend applies the rule in [`adjust_recommendation_probabilities_for_price()`](Back_end/main.py#L390). The Recommended probability is multiplied by:

```text
price benchmark / entered price
```

The Not Recommended probability becomes the remainder. This is a separate business rule after the Random Forest; it is not a learned tree rule.

#### Simple example

```text
Raw model probability: Recommended 80%, Not Recommended 20%
Similar-phone benchmark: $400
Entered price: $500

Adjusted Recommended = 80% x ($400 / $500) = 64%
Adjusted Not Recommended = 100% - 64% = 36%
```

In this example, the adjusted verdict is still Recommended, and the displayed confidence is 64%. If the price is at or below the benchmark, the backend does not reduce the model probability.

### Step 6: the backend returns the explanation

The backend calculates SHAP values for the same phone, groups transformed columns to the 14 original features, and includes the separate price effect in the Price contribution when the price rule is active.

The response includes the recommendation, confidence, raw Random Forest probabilities, final probabilities, benchmark information, baseline, and all 14 explanation factors. The frontend displays the verdict, confidence, benchmark, and explanations.

### Main recommendation routes

| Route | What it does |
|---|---|
| `GET /phones/options` | Returns filter suggestions, numeric ranges, and prediction form ranges. |
| `GET /phones` | Searches and pages through catalog phones. |
| `POST /phones/recommendations` | Scores catalog candidates with the Random Forest and compares them with supplied preferences. |
| `POST /phones/{phone_id}/recommendation` | Returns a recommendation for one phone already in the catalog. |
| `POST /phones/predict-new` | Predicts for a new phone and returns the local explanation. |
| `GET /model/metrics` | Returns separate held-out model evaluation and global importance information. The prediction result card does not show these evaluation metrics. |

### Confidence is not a promise

The prediction screen's confidence is the larger of the final class probabilities. It is the model's estimate, not a guarantee, a phone quality score, or proof that the dataset labels are correct.

---

## 8. Backend walkthrough: catalog and supporting features

### Catalog search and ranking

`search_phones()` receives optional filters, drops empty values, and calls `rank_phone_matches()`. The ranking code compares numeric fields, checks text similarity, and checks yes/no sensor values. It places exact matches first and then ranks close matches. It supports paging with `offset` and `limit`.

The match score answers, "How close is this catalog phone to the filters?" It is not the Random Forest probability. A recommendation endpoint can also return a separate preference match score alongside its model result.

### Ratings and popularity

- `POST /phones/{phone_id}/rating` checks that the phone exists and that the rating is in range. It updates a per-phone sum and count in SQLite, then calculates the average.
- `POST /phones/search-interest` increments counts for the top catalog matches to a search.
- `GET /phones/popular` returns catalog phones with the highest recorded search counts.

The app stores per-phone totals for these features rather than saving raw search phrases.

### PDF downloads

`build_phone_pdf()` creates the PDF content in memory. The export endpoints return it as an attachment:

- `GET /phones/export/pdf` exports phones matching the active filters.
- `GET /phones/{phone_id}/pdf` exports one phone.

The frontend receives the response as a file blob and asks the browser to download it.

### Admin and catalog editing

The first admin signup creates the single admin account. The backend hashes the password with a random salt. After login, it returns a random session token, but stores the token's hash in SQLite. Admin routes check the token and its expiry.

Admin create, update, and delete routes modify the catalog CSV. They do not update the training or test CSVs, and they do not retrain the forest. The app recalculates a catalog phone's recommendation label using the already-fitted model.

The backend currently allows all CORS origins, which is suitable only for local development. A public deployment needs a restricted origin list, HTTPS, and protection for the first-admin signup and database files.

#### Why the signup page is not showing

The admin page asks `GET /admin/status` whether an account is already set up. When the response says `configured: true`, the page opens in sign-in mode. The switch between signup and sign-in is only shown when `configured` is false. The backend also rejects a second account.

When `Back_end/admin_auth.sqlite3` contains an admin account, this app shows sign-in instead of first-time signup. If the status request cannot reach the backend, the page also defaults to sign-in and shows an error. If the browser is connected to a different backend, that server may have a different database and status. For this workspace, the old damaged database is preserved as `Back_end/admin_auth.sqlite3.corrupt-backup`; the active database is empty, and `/admin/status` currently returns `configured: false`.

#### How to reset the local admin account

There is no password-reset screen or password-reset API in this project. If you know the password, sign in as usual. If you own this local development copy and want to create a new first admin, you can reset its authentication database. **This removes the existing admin account and logs out all admin sessions. Do not do it on a shared or production server without authorization.**

1. Stop the backend with `Ctrl+C`.
2. Rename the exact authentication database so it is preserved as a backup.
3. Restart the backend.
4. The backend creates a fresh empty database. The admin page then sees `configured: false` and shows signup.

PowerShell commands from the repository root:

```powershell
if (Test-Path Back_end\admin_auth.sqlite3.backup) { throw "Choose a new backup name first." }
Move-Item -LiteralPath Back_end\admin_auth.sqlite3 -Destination Back_end\admin_auth.sqlite3.backup
python -m uvicorn Back_end.main:app --reload
```

Keep the backup safe. Do not remove `phone_popularity.sqlite3`; it is a separate file for popularity and rating totals, not admin login. If `REACT_APP_API_URL` points to another backend, resetting this local file will not reset that other server.

---

## 9. Frontend walkthrough

### `index.js`: start React

[`Front_end/src/index.js`](Front_end/src/index.js) mounts the React app into the page:

**Source line:** [React root setup](Front_end/src/index.js#L7)

```javascript
// Find the page element where React will place the app.
const root = ReactDOM.createRoot(document.getElementById('root'));
// Start the main app inside React's development checks.
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

**How to explain it:**

- The browser page has a root element.
- React attaches the app to that element.
- `App` is the main component that selects which screen to show.

### `App.js`: the catalog finder and main navigation

[`Front_end/src/App.js`](Front_end/src/App.js) is the central frontend component. It:

- tracks the current screen and language;
- loads phone options, the first catalog page, and popular phones;
- sends filter searches to `GET /phones`;
- requests recommendations for catalog phones;
- sends ratings and search-interest updates;
- loads more search results;
- downloads PDF files;
- opens the welcome, prediction, and admin screens.

For example, the initial page load asks the backend for options, phones, and popular phones. The search handler sends only non-empty filters. This keeps the browser form connected to the backend API.

### `PredictionPage.js`: new-phone form and result

[`Front_end/src/PredictionPage.js`](Front_end/src/PredictionPage.js) contains the new-phone form. It:

1. Loads suggestion values and input ranges from `/phones/options`.
2. Keeps the form values in React state.
3. Converts numeric form values from strings to numbers.
4. Sends the request to `/phones/predict-new`.
5. Shows the verdict, confidence, price benchmark, baseline, and all 14 factors.
6. Shows each factor's local contribution separately from its global importance.

The result screen does not show held-out evaluation metrics. This keeps the live phone recommendation separate from model evaluation.

### `AdminPanel.js`: admin screen

[`Front_end/src/AdminPanel.js`](Front_end/src/AdminPanel.js) handles the admin signup/sign-in flow and catalog editor. It sends the session token in the `X-Admin-Token` header for protected API requests. Admins can add, edit, or delete catalog entries.

### Other frontend files

| File | Main job |
|---|---|
| [`Front_end/src/WelcomeScreen.js`](Front_end/src/WelcomeScreen.js) | Shows the welcome page and navigation actions. |
| [`Front_end/src/App.css`](Front_end/src/App.css) | Styles page layouts, forms, cards, and responsive screen behavior. |
| [`Front_end/src/index.css`](Front_end/src/index.css) | Sets global page and typography styles. |
| [`Front_end/src/setupTests.js`](Front_end/src/setupTests.js) | Sets up the test environment. |
| [`Front_end/src/reportWebVitals.js`](Front_end/src/reportWebVitals.js) | Optional Create React App performance-measurement helper. |

---

## 10. Tests and how to discuss reliability

### Backend tests

[`Back_end/tests/test_api.py`](Back_end/tests/test_api.py) uses FastAPI's `TestClient` to call API routes without starting a separate web server. It checks route responses, invalid input, prediction output, explanation factors, ratings, popularity, PDF downloads, and admin behavior.

The test setup redirects mutable catalog and SQLite paths to a temporary directory. This helps keep tests from changing the developer's normal data files.

**Why this folder matters:** tests are repeatable checks that catch a broken route or unexpected response before a person has to find the problem while using the app. A test can check both the normal result and invalid input. The fixture also gives each test temporary catalog and database paths, so changes made during a test are cleaned up afterward.

The new-phone response test starts at [line 178](Back_end/tests/test_api.py#L178); the setup that creates temporary paths starts at [line 14](Back_end/tests/test_api.py#L14).

Run the backend tests from the repository root:

```powershell
python -m unittest discover -s Back_end\tests -v
```

### Frontend tests

[`Front_end/src/App.test.js`](Front_end/src/App.test.js) tests user-visible React behavior and mocks Axios, so these tests do not need a live backend.

Run them from the frontend folder:

```powershell
cd Front_end
npm test -- --watchAll=false
```

The frontend build command is:

```powershell
npm run build
```

---

## 11. Main project files: what to point at

### Backend files

| File | What it does |
|---|---|
| [`Back_end/main.py`](Back_end/main.py) | Main API server. Loads and validates CSV data, fits the model at startup, defines routes, applies the new-phone price rule, prepares SHAP explanations, handles catalog operations, admin authentication, popularity, ratings, and PDFs. |
| [`Back_end/recommendation_model.py`](Back_end/recommendation_model.py) | Defines the 14 model inputs, cleans values, creates numeric/category/text preprocessing, fits the Random Forest, maps transformed columns back to original fields, and calculates grouped importance. |
| [`Back_end/prepare_recommendation_datasets.py`](Back_end/prepare_recommendation_datasets.py) | Validates the source file and creates the catalog, training, and test CSVs. Running it overwrites those derived files. |
| [`Back_end/requirements.txt`](Back_end/requirements.txt) | Lists Python packages needed by the backend. |
| [`Back_end/tests/test_api.py`](Back_end/tests/test_api.py) | Tests backend routes and behavior with temporary file paths. |
| [`Back_end/Smartphone_Full_Dataset.csv`](Back_end/Smartphone_Full_Dataset.csv) | Source phone data used to create the derived datasets. |
| [`Back_end/SmartphoneDataset_Catalog_Clean.csv`](Back_end/SmartphoneDataset_Catalog_Clean.csv) | Phone records used for browse and search features. |
| [`Back_end/SmartphoneDataset_Training_Clean.csv`](Back_end/SmartphoneDataset_Training_Clean.csv) | Records used to fit the Random Forest. |
| [`Back_end/SmartphoneDataset_Test.csv`](Back_end/SmartphoneDataset_Test.csv) | Separate records used for model evaluation. |

### Frontend files

| File | What it does |
|---|---|
| [`Front_end/src/index.js`](Front_end/src/index.js) | Starts React and mounts `App`. |
| [`Front_end/src/App.js`](Front_end/src/App.js) | Main state, navigation, catalog requests, finder results, ratings, PDF downloads, and popular phones. |
| [`Front_end/src/PredictionPage.js`](Front_end/src/PredictionPage.js) | New-phone form and prediction explanation display. |
| [`Front_end/src/AdminPanel.js`](Front_end/src/AdminPanel.js) | Admin sign-in and catalog editor. |
| [`Front_end/src/WelcomeScreen.js`](Front_end/src/WelcomeScreen.js) | Welcome screen and navigation choices. |
| [`Front_end/src/App.css`](Front_end/src/App.css) and [`Front_end/src/index.css`](Front_end/src/index.css) | Component styles and global styles. |
| [`Front_end/src/App.test.js`](Front_end/src/App.test.js) | Frontend behavior tests. |
| [`Front_end/package.json`](Front_end/package.json) | Frontend dependencies and start, test, and build commands. |
| [`Front_end/README.md`](Front_end/README.md) | Frontend setup and project notes. |

## 12. File-by-file code reading script

Use this section when you open the project in VS Code. Each small code block is a teaching copy of real code. Comments in the source files explain the important logic; extra comments in these examples are speaking notes for the presentation. You do not need to read every line in every file. Focus on the lines below and use the short explanation after each example.

### A. Backend entry and API: `Back_end/main.py`

Open [`Back_end/main.py`](Back_end/main.py), especially [`predict_new_phone()`](Back_end/main.py#L1369), [`get_admin_status()`](Back_end/main.py#L1874), and [`admin_signup()`](Back_end/main.py#L1879).

This file is the backend's main work area. It loads the data, starts the model, checks requests, and defines the URLs the frontend calls. The status route above is at [line 1874](Back_end/main.py#L1874).

```python
@app.get("/admin/status")
def get_admin_status():
    # Tell the page whether the first admin account already exists.
    return {"configured": admin_account_configured()}
```

    **Source line:** [admin status route](Back_end/main.py#L1874)

    **Say this:** "The website asks this small endpoint whether an admin account already exists. The answer decides whether it should show first-time signup or the sign-in form."

The new-phone route uses these key steps:

```python
# Turn the form data into the shape used by the model.
candidate_frame = pd.DataFrame([candidate])
candidate_features = build_model_features(candidate_frame)
# Ask the trained forest for its class and probability values.
random_forest_prediction, _, probabilities = recommendation_decision(
    candidate_features
)
```

**Source line:** [new-phone feature preparation](Back_end/main.py#L1403)

**Say this:** "First the backend puts the phone values into one row. Then it prepares the 14 model fields. Finally it asks the trained forest for the prediction."

Other useful names to point at in this file:

- `validate_source_dataset()` checks that the CSV files have the right columns and usable values.
- `build_api_dataset()` prepares readable fields for the website.
- `evaluate_model()` checks the fitted model against the separate test data.
- `search_phones()` receives finder filters and returns one page of phones.
- `rank_phone_matches()` orders exact and close matches.
- `catalog_price_benchmark()` finds a comparison price for a new phone.
- `recommended_shap_contributions()` prepares the per-phone explanation.
- `build_phone_pdf()` creates a PDF in memory.
- `admin_login()`, `require_admin()`, and the `/admin/phones` routes manage protected catalog edits.

### B. Model setup: `Back_end/recommendation_model.py`

Open [`Back_end/recommendation_model.py`](Back_end/recommendation_model.py), especially [`MODEL_FEATURE_COLUMNS`](Back_end/recommendation_model.py#L22), [`build_model_features()`](Back_end/recommendation_model.py#L91), [`build_classifier()`](Back_end/recommendation_model.py#L129), and [`feature_importance_weights()`](Back_end/recommendation_model.py#L243).

```python
# Keep the model's input list in one place.
MODEL_FEATURE_COLUMNS = (
    "Brand", "Series_Tier", "Price_USD", "Processor",
    "RAM_GB", "Storage_GB", "Battery_mAh", "Display_Spec",
    "Refresh_Rate_Hz", "Camera_Spec", "OperatingSystem",
    "Network_Connectivity", "Has_Fingerprint", "Has_Face_Unlock",
)

# Select just those columns before sending a phone to the model.
features = frame.loc[:, MODEL_FEATURE_COLUMNS].copy()
```

**Say this:** "This list is the agreement between the data and the model. It says which 14 phone details the model is allowed to use. The helper selects those details and leaves things like the phone name out."

The same file contains the preprocessing and Random Forest code shown earlier. Its helper functions also turn RAM strings into numbers, clean prices, map encoded model columns back to fields like Camera or Brand, and add up each original field's importance.

### C. Preparing data: `Back_end/prepare_recommendation_datasets.py`

Open [`Back_end/prepare_recommendation_datasets.py`](Back_end/prepare_recommendation_datasets.py), especially [`clean_source()`](Back_end/prepare_recommendation_datasets.py#L55), [`split_training_test()`](Back_end/prepare_recommendation_datasets.py#L105), and [`prepare_datasets()`](Back_end/prepare_recommendation_datasets.py#L150).

The split example in Section 4 shows the key lines. Use these words:

> This file checks the main CSV, splits it into training and test parts, and writes the catalog and both model datasets. It is a preparation tool, not something to run each time the app starts. Running it replaces the prepared CSV files.

### D. Backend checks: `Back_end/tests/test_api.py`

Open [`Back_end/tests/test_api.py`](Back_end/tests/test_api.py), especially [`ApiRouteTests`](Back_end/tests/test_api.py#L11), its temporary-path setup at [line 14](Back_end/tests/test_api.py#L14), and the prediction test at [line 178](Back_end/tests/test_api.py#L178).

```python
# The test has already sent a realistic new-phone request.
self.assertEqual(response.status_code, 200)
prediction = response.json()
# Check that the response explains all model features.
self.assertEqual(
    {factor["feature"] for factor in prediction["explanation_factors"]},
    set(api.MODEL_FEATURE_COLUMNS),
)
```

**Say this:** "These tests send requests directly to the backend without opening a browser. They check both the answer and that all 14 feature explanations are present. Temporary files keep the tests away from the normal database and catalog."

### E. React starts here: `Front_end/src/index.js`

Open [`Front_end/src/index.js`](Front_end/src/index.js). The React root is created at [line 7](Front_end/src/index.js#L7); the short mount example is in Section 9.

**Say this:** "This is the front door for the React interface. It finds the page's root element and places the main `App` inside it."

### F. Main finder and navigation: `Front_end/src/App.js`

Open [`Front_end/src/App.js`](Front_end/src/App.js), especially [`App()`](Front_end/src/App.js#L223) and [`searchPhones()`](Front_end/src/App.js#L333).

```javascript
// Ask the backend for phones matching the current filters.
const response = await axios.get(`${API_URL}/phones`, {
  params: requestParams(params),
});
// Save the returned page so React can draw the phone cards.
setPhones(response.data.items);
setTotal(response.data.total);
```

**Say this:** "The finder sends the selected filters to the backend. When the phones come back, the app saves them in its screen state and React refreshes the list."

`App.js` also chooses whether the visitor sees the welcome page, finder, prediction form, or admin panel. It handles ratings and PDF downloads as well.

### G. New phone form and result: `Front_end/src/PredictionPage.js`

Open [`Front_end/src/PredictionPage.js`](Front_end/src/PredictionPage.js), especially [`submit()`](Front_end/src/PredictionPage.js#L209).

```javascript
// Number boxes arrive from the browser as text, so turn them into numbers.
numericFields.forEach((field) => {
  payload[field] = Number(payload[field]);
});
// Send all entered phone details to the prediction endpoint.
const response = await axios.post(`${API_URL}/phones/predict-new`, payload);
// Keep the answer so the result section can show it.
setResult(response.data);
```

**Say this:** "The form sends the whole phone record, not one feature by itself. The backend predicts using all 14 model features. The page then shows the verdict and the explanation it received."

### H. Admin signup and sign-in: `Front_end/src/AdminPanel.js`

Open [`Front_end/src/AdminPanel.js`](Front_end/src/AdminPanel.js), especially the `/admin/status` check at [line 251](Front_end/src/AdminPanel.js#L251) and [`signUp()`](Front_end/src/AdminPanel.js#L353).

```javascript
// Read the backend's answer about whether an admin already exists.
const configured = response.data.configured;
setAccountConfigured(configured);
// Existing account means sign-in; an empty database means first-time signup.
setAuthMode(configured ? "signin" : "signup");
```

The signup function sends the new account details to `POST /admin/signup`. After a successful signup, the page changes to sign-in. The sign-up/sign-in switch is rendered only when `accountConfigured === false`, so it is intentionally absent after the first account is created.

**Say this:** "There is only one first-time signup. Once the backend reports that an admin exists, the page only offers sign-in. This protects the admin area from creating extra accounts through the normal screen."

### I. Welcome page: `Front_end/src/WelcomeScreen.js`

Open [`Front_end/src/WelcomeScreen.js`](Front_end/src/WelcomeScreen.js), especially [`WelcomeScreen()`](Front_end/src/WelcomeScreen.js#L3).

```javascript
<button type="button" onClick={onContinue}>
  Find my phone
</button>
<button type="button" onClick={onPredict}>
  Predict a new phone
</button>
```

**Say this:** "The welcome page shows the main choices. It does not decide how navigation works by itself; it calls functions that `App.js` passes into it."

### J. Frontend checks: `Front_end/src/App.test.js`

Open [`Front_end/src/App.test.js`](Front_end/src/App.test.js), especially the first-admin test at [line 418](Front_end/src/App.test.js#L418).

```javascript
// Render the app with its API calls replaced by test replies.
render(<App />);
// The test checks what the visitor can see and do.
fireEvent.click(screen.getByRole("button", { name: "Admin" }));
expect(
  await screen.findByRole("heading", { name: "Create the admin account" })
).toBeInTheDocument();
```

**Say this:** "The frontend tests pretend to be the backend and check the screen from a visitor's point of view. One test checks first-time signup; other tests check prediction explanations, search, ratings, and downloads."

### K. Styles: `App.css` and `index.css`

Open [`Front_end/src/App.css`](Front_end/src/App.css) and [`Front_end/src/index.css`](Front_end/src/index.css); the example selector starts at [line 15](Front_end/src/App.css#L15).

```css
/* Give the recommendation button a clear size and color. */
.phone-recommendation-button {
  min-height: 36px;
  color: #fff;
  background: var(--green);
}
```

**Say this:** "CSS controls how the app looks. `App.css` styles specific parts like cards and buttons. `index.css` sets rules shared by the whole page, such as fonts and box sizing."

### L. Settings and instructions: dependency files and READMEs

- [`Back_end/requirements.txt`](Back_end/requirements.txt) lists the Python packages used by the backend, including FastAPI, pandas, scikit-learn, SHAP, and Uvicorn.
- [`Front_end/package.json`](Front_end/package.json) lists React and Axios and defines commands such as `npm start`, `npm test`, and `npm run build`.
- [`Front_end/README.md`](Front_end/README.md) explains the app setup, model, data files, and local run commands.
- The CSV files listed in Section 11 are data, not Python code. Explain what each one is used for instead of reading thousands of rows aloud.

### Short, everyday words for the presentation

| Technical phrase | Say it this way |
|---|---|
| "The endpoint validates the payload." | "The server checks that the information is filled in and makes sense." |
| "The pipeline transforms categorical variables." | "The model changes words such as a brand name into a form it can use." |
| "The classifier returns a probability distribution." | "The model gives a probability for each answer." |
| "Global feature importance is aggregated." | "The app adds the smaller encoded parts back under the original feature name." |
| "The API response is rendered by React." | "The server sends the answer, and the website puts it on the screen." |
| "The admin account is configured." | "An admin account has already been created." |

---

## 13. Run and demonstrate the app

Use two terminals from the repository root.

### Start the backend

```powershell
python -m pip install -r Back_end\requirements.txt
python -m uvicorn Back_end.main:app --reload
```

### Start the frontend

```powershell
cd Front_end
npm ci
npm start
```

The frontend uses `http://127.0.0.1:8000` as its default API address.

### A short live demonstration

1. Open the welcome screen and explain the three main paths: finder, new-phone prediction, and admin.
2. In the finder, enter one or two filters and explain exact match, close match, and match score.
3. Open a catalog phone's recommendation and distinguish its Random Forest result from its preference match score.
4. Open new-phone prediction and enter all required fields. Use values within the ranges returned by the backend.
5. Show the verdict, confidence, price benchmark, baseline, and all 14 feature explanations.
6. Explain that local SHAP contribution and global feature importance are different measures.
7. If time allows, show a PDF export or a rating. Use a local test admin only if appropriate.
8. Close by describing the data and model limitations.

---

## 14. Limitations to mention

- The model learns patterns in the dataset labels. If labels are wrong or biased, predictions can also be wrong or biased.
- A probability is not a guarantee of phone quality.
- Global importance describes this fitted model and dataset; it is not causal evidence.
- SHAP explains model behavior, not the real-world cause of a phone's quality.
- The price rule is a separate product rule applied after the Random Forest.
- Admin catalog edits do not update the training/test sets or retrain the model.
- Similarity ranking is a practical comparison method, not a language-understanding model.
- The current CORS setup is for local development, not a public deployment.

### Suggested closing words

> Mela combines a searchable smartphone catalog with a 200-tree Random Forest. The backend validates phone details, prepares the inputs, predicts a recommendation, applies a clear price comparison for new phones, and explains the result with local SHAP contributions. The frontend presents the result and also supports catalog search, admin updates, ratings, popularity, and PDF downloads. The result is useful guidance, but it should be read with the limits of the dataset and model in mind.
