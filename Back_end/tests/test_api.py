import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from Back_end import main as api


class ApiRouteTests(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        temporary_path = Path(self.temporary_directory.name)
        self.original_dataset = api.df
        self.original_dataset_path = api.DATASET_PATH
        self.original_auth_database_path = api.AUTH_DATABASE_PATH
        self.original_popularity_database_path = api.POPULARITY_DATABASE_PATH

        api.df = self.original_dataset.copy(deep=True)
        api.DATASET_PATH = temporary_path / "catalog.csv"
        api.AUTH_DATABASE_PATH = temporary_path / "admin.sqlite3"
        api.POPULARITY_DATABASE_PATH = temporary_path / "popularity.sqlite3"
        api.initialize_auth_database()
        api.initialize_popularity_database()
        self.client = TestClient(api.app)
        self.phone_id = int(api.df.iloc[0]["Phone_ID"])
        self.phone = api.df.iloc[0]

    def tearDown(self):
        self.client.close()
        api.df = self.original_dataset
        api.DATASET_PATH = self.original_dataset_path
        api.AUTH_DATABASE_PATH = self.original_auth_database_path
        api.POPULARITY_DATABASE_PATH = self.original_popularity_database_path
        self.temporary_directory.cleanup()

    def admin_headers(self):
        response = self.client.post(
            "/admin/login",
            json={"email": "admin@example.com", "password": "test-password"},
        )
        self.assertEqual(response.status_code, 200)
        return {"X-Admin-Token": response.json()["access_token"]}

    @staticmethod
    def admin_phone_payload(model="API Test Phone"):
        return {
            "model": model,
            "brand": "Test Brand",
            "series_tier": "Mid-Range",
            "price_usd": 299,
            "processor": "Test Processor",
            "operating_system": "Android",
            "specification": "5G",
            "ram_gb": 8,
            "storage_gb": 256,
            "battery_mah": 5000,
            "display_spec": "6.5 inch OLED",
            "refresh_rate_hz": 120,
            "camera_spec": "50 MP",
            "has_fingerprint": "Yes",
            "has_face_unlock": "Yes",
        }

    def test_root_model_metrics_and_phone_options_routes(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("running", response.json()["message"])

        response = self.client.get("/model/metrics")
        self.assertEqual(response.status_code, 200)
        metrics = response.json()
        self.assertEqual(metrics["model"], "RandomForestClassifier")
        self.assertEqual(metrics["test_rows"], len(api.test_df))
        self.assertEqual(metrics["training_rows"], len(api.training_df))
        self.assertEqual(len(metrics["confusion_matrix"]["matrix"]), 2)
        self.assertNotIn("recommendation_safeguards", metrics)
        self.assertNotIn("Model", metrics["feature_columns"])
        self.assertNotIn("Rating", metrics["feature_columns"])
        feature_importance = metrics["feature_importance"]
        self.assertEqual(
            {item["feature"] for item in feature_importance},
            set(api.MODEL_FEATURE_COLUMNS),
        )
        self.assertAlmostEqual(
            sum(item["importance_percentage"] for item in feature_importance),
            100,
            places=1,
        )

        response = self.client.get("/phones/options")
        self.assertEqual(response.status_code, 200)
        self.assertIn("models", response.json())
        self.assertNotIn("ratings", response.json())
        self.assertNotIn("memories", response.json())
        self.assertNotIn("rating", api.AdminPhoneInput.model_fields)
        self.assertNotIn("memory", api.AdminPhoneInput.model_fields)
        self.assertGreater(response.json()["max_price"], 0)
        self.assertEqual(
            response.json()["prediction_input_ranges"],
            api.PREDICTION_INPUT_RANGES,
        )
        self.assertEqual(
            response.json()["prediction_tier_price_ranges"],
            api.PREDICTION_TIER_PRICE_RANGES,
        )

    def test_phone_search_route_and_validation(self):
        response = self.client.get("/phones", params={"limit": 1})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["total"], len(api.df))
        self.assertEqual(len(response.json()["items"]), 1)

        response = self.client.get("/phones", params={"sort": "invalid"})
        self.assertEqual(response.status_code, 422)

    def test_phone_model_name_is_not_a_recommendation_predictor(self):
        first_phone = self.phone.copy()
        second_phone = self.phone.copy()
        second_phone["Model"] = "Unrelated Model Name"

        first_features = api.build_model_features(first_phone)
        second_features = api.build_model_features(second_phone)

        api.pd.testing.assert_frame_equal(first_features, second_features)

    def test_recommendation_routes_and_validation(self):
        response = self.client.post(
            "/phones/recommendations",
            json={"model": str(self.phone["Model"]), "limit": 2},
        )
        self.assertEqual(response.status_code, 200)
        self.assertGreater(response.json()["total"], 0)
        self.assertNotIn("safeguards_applied", response.json()["items"][0])

        response = self.client.post("/phones/recommendations", json={})
        self.assertEqual(response.status_code, 422)

        response = self.client.post(
            f"/phones/{self.phone_id}/recommendation",
            json={"ram_gb": 8},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["phone_id"], self.phone_id)
        self.assertNotIn("safeguards_applied", response.json())

        response = self.client.post(
            "/phones/999999999/recommendation",
            json={},
        )
        self.assertEqual(response.status_code, 404)

    def test_new_phone_prediction_route_and_validation(self):
        response = self.client.post(
            "/phones/predict-new",
            json={
                "model": "Prediction Test Phone",
                "brand": "Test Brand",
                "series_tier": "Mid-Range",
                "price_usd": 299,
                "processor": "Test Processor",
                "ram_gb": 8,
                "storage_gb": 256,
                "battery_mah": 5000,
                "display_spec": "6.5 inch OLED",
                "refresh_rate_hz": 120,
                "camera_spec": "50 MP",
                "operating_system": "Android",
                "network_connectivity": "5G",
                "has_fingerprint": "Yes",
                "has_face_unlock": "Yes",
            },
        )
        self.assertEqual(response.status_code, 200)
        prediction = response.json()
        self.assertIn(prediction["recommendation"], {"Recommended", "Not Recommended"})
        self.assertIn("random_forest_prediction", prediction)
        self.assertIn("class_probabilities", prediction)
        self.assertNotIn("safeguards_applied", prediction)
        self.assertNotIn("decision_source", prediction)
        self.assertTrue(prediction["explanation_factors"])
        self.assertTrue(
            all(
                "importance_percentage" in factor
                and "impact_percentage_points" in factor
                for factor in prediction["explanation_factors"]
            )
        )
        self.assertEqual(
            {factor["feature"] for factor in prediction["explanation_factors"]},
            set(api.MODEL_FEATURE_COLUMNS) - {"Rating"},
        )

        response = self.client.post("/phones/predict-new", json={})
        self.assertEqual(response.status_code, 422)

    def test_new_phone_prediction_rejects_numeric_values_outside_training_range(self):
        payload = {
            "model": "Out of Range Test Phone",
            "brand": "Test Brand",
            "series_tier": "Flagship",
            "price_usd": 1_000_000,
            "processor": "Test Processor",
            "ram_gb": 8,
            "storage_gb": 256,
            "battery_mah": 5000,
            "display_spec": "6.5 inch OLED",
            "refresh_rate_hz": 120,
            "camera_spec": "50 MP",
            "operating_system": "Android",
            "network_connectivity": "5G",
            "has_fingerprint": "Yes",
            "has_face_unlock": "Yes",
        }
        response = self.client.post("/phones/predict-new", json=payload)
        self.assertEqual(response.status_code, 422)

        payload["price_usd"] = 299
        payload["series_tier"] = "Mid-Range"
        payload["ram_gb"] = 1
        response = self.client.post("/phones/predict-new", json=payload)
        self.assertEqual(response.status_code, 422)

    def test_phone_endpoints_reject_negative_numeric_values(self):
        prediction_payload = {
            "model": "Negative Input Test Phone",
            "brand": "Test Brand",
            "series_tier": "Mid-Range",
            "price_usd": 299,
            "processor": "Test Processor",
            "ram_gb": 8,
            "storage_gb": 256,
            "battery_mah": 5000,
            "display_spec": "6.5 inch OLED",
            "refresh_rate_hz": 120,
            "camera_spec": "50 MP",
            "operating_system": "Android",
            "network_connectivity": "5G",
            "has_fingerprint": "Yes",
            "has_face_unlock": "Yes",
        }
        signup_response = self.client.post(
            "/admin/signup",
            json={
                "full_name": "Test Admin",
                "email": "admin@example.com",
                "password": "test-password",
            },
        )
        self.assertEqual(signup_response.status_code, 201)
        admin_headers = self.admin_headers()

        for field in (
            "price_usd",
            "ram_gb",
            "storage_gb",
            "battery_mah",
            "refresh_rate_hz",
        ):
            with self.subTest(endpoint="prediction", field=field):
                payload = {**prediction_payload, field: -1}
                response = self.client.post("/phones/predict-new", json=payload)
                self.assertEqual(response.status_code, 422)

            with self.subTest(endpoint="admin", field=field):
                payload = {**self.admin_phone_payload(), field: -1}
                response = self.client.post(
                    "/admin/phones",
                    json=payload,
                    headers=admin_headers,
                )
                self.assertEqual(response.status_code, 422)

    def test_new_phone_prediction_rejects_prices_below_tier_minimum(self):
        payload = {
            "model": "Tier Price Test Phone",
            "brand": "Test Brand",
            "series_tier": "Budget",
            "price_usd": 61,
            "processor": "Test Processor",
            "ram_gb": 4,
            "storage_gb": 64,
            "battery_mah": 4000,
            "display_spec": "6.1 inch LCD",
            "refresh_rate_hz": 60,
            "camera_spec": "13 MP",
            "operating_system": "Android",
            "network_connectivity": "4G",
            "has_fingerprint": "No",
            "has_face_unlock": "No",
        }
        response = self.client.post("/phones/predict-new", json=payload)
        self.assertEqual(response.status_code, 200)

        payload["series_tier"] = "Mid-Range"
        payload["price_usd"] = 100
        response = self.client.post("/phones/predict-new", json=payload)
        self.assertEqual(response.status_code, 422)
        self.assertIn("may indicate a counterfeit", response.json()["detail"])

        payload["series_tier"] = "Flagship"
        payload["price_usd"] = 50
        response = self.client.post("/phones/predict-new", json=payload)
        self.assertEqual(response.status_code, 422)
        self.assertIn("may indicate a counterfeit", response.json()["detail"])

    def test_expensive_new_phone_reduces_recommendation_probability(self):
        payload = {
            "model": "Expensive Budget Test Phone",
            "brand": "Test Brand",
            "series_tier": "Budget",
            "price_usd": 350,
            "processor": "Test Processor",
            "ram_gb": 4,
            "storage_gb": 64,
            "battery_mah": 4000,
            "display_spec": "6.1 inch LCD",
            "refresh_rate_hz": 60,
            "camera_spec": "13 MP",
            "operating_system": "Android",
            "network_connectivity": "4G",
            "has_fingerprint": "No",
            "has_face_unlock": "No",
        }
        probabilities = [
            0.8 if label == "Recommended" else 0.2
            for label in api.model.classes_
        ]
        with patch.object(
            api,
            "recommendation_decision",
            return_value=("Recommended", 80, probabilities),
        ):
            response = self.client.post("/phones/predict-new", json=payload)

        self.assertEqual(response.status_code, 200)
        prediction = response.json()
        benchmark = prediction["price_benchmark_usd"]
        expected_recommended_probability = round(80 * benchmark / 350, 2)
        self.assertEqual(
            prediction["class_probabilities"]["Recommended"],
            expected_recommended_probability,
        )
        self.assertEqual(
            prediction["class_probabilities"]["Not Recommended"],
            100 - expected_recommended_probability,
        )
        self.assertEqual(prediction["price_penalty_ratio"], round(benchmark / 350, 4))
        self.assertEqual(
            prediction["random_forest_class_probabilities"]["Recommended"], 80
        )
        self.assertEqual(
            prediction["random_forest_class_probabilities"]["Not Recommended"], 20
        )

        payload["series_tier"] = "Flagship"
        payload["price_usd"] = 2000
        with patch.object(
            api,
            "recommendation_decision",
            return_value=("Recommended", 80, probabilities),
        ):
            response = self.client.post("/phones/predict-new", json=payload)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json()["class_probabilities"]["Recommended"],
            round(
                80
                * min(1, response.json()["price_benchmark_usd"] / 2000),
                2,
            ),
        )

    def test_price_benchmark_uses_similar_specs_and_tier_fallback(self):
        phone = self.phone
        matching_values = {
            "brand": str(phone["Brand"]),
            "series_tier": str(phone["Series_Tier"]),
            "ram_gb": api.parse_ram_gb(phone["RAM"]),
            "storage_gb": float(phone["Storage_GB"]),
            "battery_mah": float(phone["Battery_mAh"]),
            "refresh_rate_hz": float(phone["Refresh_Rate_Hz"]),
            "processor": str(phone["Processor"]),
            "operating_system": str(phone["OperatingSystem"]),
            "display_spec": str(phone["Display_Spec"]),
            "camera_spec": str(phone["Camera_Spec"]),
            "network_connectivity": str(phone["Network_Connectivity"]),
            "has_fingerprint": str(phone["Has_Fingerprint"]),
            "has_face_unlock": str(phone["Has_Face_Unlock"]),
        }
        benchmark, source = api.catalog_price_benchmark(matching_values)
        self.assertEqual(source, "similar_phones")
        self.assertGreater(benchmark, 0)

        unmatched_values = {
            **matching_values,
            "brand": "Unknown brand",
            "series_tier": "Budget",
            "ram_gb": 24,
            "storage_gb": 1024,
            "battery_mah": 10000,
            "refresh_rate_hz": 1000,
            "processor": "Unmatched processor",
            "operating_system": "Unknown OS",
            "display_spec": "Unmatched display",
            "camera_spec": "Unmatched camera",
            "network_connectivity": "Unknown network",
            "has_fingerprint": "No",
            "has_face_unlock": "No",
        }
        benchmark, source = api.catalog_price_benchmark(unmatched_values)
        self.assertEqual(source, "tier_fallback")
        self.assertEqual(benchmark, api.PREDICTION_TIER_PRICE_RANGES["Budget"]["maximum"])

    def test_out_of_training_range_price_has_no_training_label_association(self):
        highest_training_price = float(api.training_df["Price_USD"].max())
        association = api.training_label_association(
            "Price_USD", highest_training_price + 1
        )

        self.assertIsNone(association["recommendation_rate"])
        self.assertEqual(association["phone_count"], 0)
        self.assertEqual(association["scope"], "outside_training_range")

    def test_new_phone_prediction_uses_configured_tier_price_bounds(self):
        payload = {
            "model": "Tier Boundary Test Phone",
            "brand": "Test Brand",
            "series_tier": "Budget",
            "price_usd": 60,
            "processor": "Test Processor",
            "ram_gb": 4,
            "storage_gb": 64,
            "battery_mah": 4000,
            "display_spec": "6.1 inch LCD",
            "refresh_rate_hz": 60,
            "camera_spec": "13 MP",
            "operating_system": "Android",
            "network_connectivity": "4G",
            "has_fingerprint": "No",
            "has_face_unlock": "No",
        }
        cases = (
            ("Budget", 60, 200),
            ("Budget", 175, 200),
            ("Mid-Range", 180, 200),
            ("Mid-Range", 600, 200),
            ("Flagship", 650, 200),
            ("Flagship", 1500, 200),
        )
        for tier, price, expected_status in cases:
            with self.subTest(tier=tier, price=price):
                payload["series_tier"] = tier
                payload["price_usd"] = price
                response = self.client.post("/phones/predict-new", json=payload)
                self.assertEqual(response.status_code, expected_status)

        payload["series_tier"] = "Budget"
        payload["price_usd"] = 175.01
        response = self.client.post("/phones/predict-new", json=payload)
        self.assertEqual(response.status_code, 200)

    def test_new_phone_prediction_rejects_incompatible_chipset_brand(self):
        payload = {
            "model": "Brand Processor Test Phone",
            "brand": "Samsung",
            "series_tier": "Mid-Range",
            "price_usd": 299,
            "processor": "Apple A16 Bionic, Hexa Core",
            "ram_gb": 8,
            "storage_gb": 256,
            "battery_mah": 5000,
            "display_spec": "6.5 inch OLED",
            "refresh_rate_hz": 120,
            "camera_spec": "50 MP",
            "operating_system": "Android",
            "network_connectivity": "5G",
            "has_fingerprint": "Yes",
            "has_face_unlock": "Yes",
        }
        response = self.client.post("/phones/predict-new", json=payload)
        self.assertEqual(response.status_code, 422)
        self.assertIn("require the Apple brand", response.json()["detail"])

        payload["brand"] = "Apple"
        response = self.client.post("/phones/predict-new", json=payload)
        self.assertEqual(response.status_code, 200)

    def test_low_spec_phone_uses_classifier_prediction_without_threshold_override(self):
        def predict_proba(features):
            if float(features.iloc[0]["Price_USD"]) == 99:
                return api.np.array([[0.2, 0.8]])
            return api.np.array([[0.9, 0.1]])

        with patch.object(
            api.model,
            "predict_proba",
            side_effect=predict_proba,
        ):
            response = self.client.post(
                "/phones/predict-new",
                json={
                    "model": "Low Spec Test Phone",
                    "brand": "Test Brand",
                    "series_tier": "Budget",
                    "price_usd": 99,
                    "processor": "Basic Processor",
                    "ram_gb": 4,
                    "storage_gb": 64,
                    "battery_mah": 4000,
                    "display_spec": "6.1 inch LCD",
                    "refresh_rate_hz": 60,
                    "camera_spec": "13 MP",
                    "operating_system": "Android",
                    "network_connectivity": "4G",
                    "has_fingerprint": "No",
                    "has_face_unlock": "No",
                },
            )

        self.assertEqual(response.status_code, 200)
        result = response.json()
        self.assertEqual(result["recommendation"], "Recommended")
        self.assertEqual(result["random_forest_prediction"], "Recommended")
        expected_recommended_probability = 80 * result["price_penalty_ratio"]
        expected_not_recommended_probability = 100 - expected_recommended_probability
        self.assertEqual(
            result["confidence"],
            round(
                max(
                    expected_recommended_probability,
                    expected_not_recommended_probability,
                ),
                2,
            ),
        )
        self.assertNotIn("safeguards_applied", result)
        price_effect = next(
            factor
            for factor in result["explanation_factors"]
            if factor["feature"] == "Price_USD"
        )
        self.assertIsInstance(price_effect["impact_percentage_points"], float)
        self.assertGreater(price_effect["importance_percentage"], 0)
        ram_effect = next(
            factor
            for factor in result["explanation_factors"]
            if factor["feature"] == "RAM_GB"
        )
        self.assertEqual(ram_effect["training_label_recommendation_rate"], 0)
        self.assertGreater(ram_effect["training_label_phone_count"], 0)

    def test_low_ram_and_storage_are_not_overruled_by_display_specification(self):
        response = self.client.post(
            "/phones/predict-new",
            json={
                "model": "Galaxy",
                "brand": "Samsung",
                "series_tier": "Mid-Range",
                "price_usd": 500,
                "processor": "Exynos 1380, Octa Core, 2.4 GHz",
                "ram_gb": 4,
                "storage_gb": 64,
                "battery_mah": 5000,
                "display_spec": "6.5 inches, 120Hz AMOLED/LCD Punch-Hole Display",
                "refresh_rate_hz": 120,
                "camera_spec": "50 MP Main + Ultra-Wide Dual/Triple Rear & Selfie Camera",
                "operating_system": "Android 14",
                "network_connectivity": "4G, VoLTE, Wi-Fi, Bluetooth",
                "has_fingerprint": "Yes",
                "has_face_unlock": "Yes",
            },
        )

        self.assertEqual(response.status_code, 200)
        result = response.json()
        self.assertEqual(result["recommendation"], "Not Recommended")
        for feature in ("RAM_GB", "Storage_GB"):
            factor = next(
                item
                for item in result["explanation_factors"]
                if item["feature"] == feature
            )
            self.assertEqual(factor["training_label_recommendation_rate"], 0)

    def test_pdf_export_routes(self):
        response = self.client.get("/phones/export/pdf")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["content-type"], "application/pdf")
        self.assertTrue(response.content.startswith(b"%PDF-"))

        response = self.client.get(f"/phones/{self.phone_id}/pdf")
        self.assertEqual(response.status_code, 200)
        self.assertIn(".pdf", response.headers["content-disposition"])
        self.assertTrue(response.content.startswith(b"%PDF-"))

        response = self.client.get("/phones/999999999/pdf")
        self.assertEqual(response.status_code, 404)

    def test_search_interest_and_popularity_routes(self):
        response = self.client.get("/phones/popular")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["items"], [])

        response = self.client.post("/phones/search-interest", json={})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["recorded"], 0)

        response = self.client.post(
            "/phones/search-interest",
            json={"model": str(self.phone["Model"])},
        )
        self.assertEqual(response.status_code, 200)
        self.assertGreater(response.json()["recorded"], 0)

        response = self.client.get("/phones/popular")
        self.assertEqual(response.status_code, 200)
        self.assertGreater(len(response.json()["items"]), 0)
        self.assertIn("recommendation_score", response.json()["items"][0])

    def test_phone_ratings_update_the_average_and_persist(self):
        previous_rating = float(self.phone["Rating"])
        response = self.client.post(
            f"/phones/{self.phone_id}/rating",
            json={"rating": 80},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["rating"], round((previous_rating + 80) / 2, 2))
        self.assertEqual(response.json()["rating_count"], 2)

        response = self.client.post(
            f"/phones/{self.phone_id}/rating",
            json={"rating": 60},
        )
        self.assertEqual(response.status_code, 200)
        expected_average = round((previous_rating + 80 + 60) / 3, 2)
        self.assertEqual(response.json()["rating"], expected_average)
        self.assertEqual(response.json()["rating_count"], 3)
        self.assertEqual(float(api.df.loc[api.df["Phone_ID"] == self.phone_id, "Rating"].iloc[0]), expected_average)
        persisted = api.pd.read_csv(api.DATASET_PATH)
        self.assertEqual(
            float(persisted.loc[persisted["Phone_ID"] == self.phone_id, "Rating"].iloc[0]),
            expected_average,
        )
        response = self.client.post(
            "/phones/999999999/rating",
            json={"rating": 75},
        )
        self.assertEqual(response.status_code, 404)

    def test_admin_can_create_phone_without_rating_and_accept_first_rating(self):
        response = self.client.post(
            "/admin/signup",
            json={
                "full_name": "Test Admin",
                "email": "admin@example.com",
                "password": "test-password",
            },
        )
        self.assertEqual(response.status_code, 201)
        payload = self.admin_phone_payload("Unrated API Test Phone")
        response = self.client.post(
            "/admin/phones",
            headers=self.admin_headers(),
            json=payload,
        )
        self.assertEqual(response.status_code, 201)
        created_phone_id = response.json()["phone_id"]
        self.assertIsNone(response.json()["rating"])

        response = self.client.post(
            f"/phones/{created_phone_id}/rating",
            json={"rating": 85},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["rating"], 85)
        self.assertEqual(response.json()["rating_count"], 1)

    def test_admin_update_preserves_visitor_average_rating(self):
        response = self.client.post(
            "/admin/signup",
            json={
                "full_name": "Test Admin",
                "email": "admin@example.com",
                "password": "test-password",
            },
        )
        self.assertEqual(response.status_code, 201)
        headers = self.admin_headers()
        rated = self.client.post(
            f"/phones/{self.phone_id}/rating",
            json={"rating": 80},
        )
        self.assertEqual(rated.status_code, 200)

        updated = self.client.put(
            f"/admin/phones/{self.phone_id}",
            headers=headers,
            json=self.admin_phone_payload("Updated API Test Phone"),
        )

        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["rating"], rated.json()["rating"])

    def test_admin_auth_and_catalog_crud_routes(self):
        response = self.client.get("/admin/status")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["configured"])

        response = self.client.get("/admin/phones")
        self.assertEqual(response.status_code, 401)

        signup_payload = {
            "full_name": "Test Admin",
            "email": "admin@example.com",
            "password": "test-password",
        }
        response = self.client.post("/admin/signup", json=signup_payload)
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json()["created"])

        response = self.client.post("/admin/signup", json=signup_payload)
        self.assertEqual(response.status_code, 409)

        response = self.client.post(
            "/admin/login",
            json={"email": "admin@example.com", "password": "wrong-password"},
        )
        self.assertEqual(response.status_code, 401)

        headers = self.admin_headers()
        response = self.client.get("/admin/status")
        self.assertTrue(response.json()["configured"])

        response = self.client.get("/admin/phones", headers=headers)
        self.assertEqual(response.status_code, 200)
        self.assertGreater(len(response.json()["items"]), 0)

        response = self.client.get(f"/admin/phones/{self.phone_id}", headers=headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["phone_id"], self.phone_id)

        response = self.client.get("/admin/phones/999999999", headers=headers)
        self.assertEqual(response.status_code, 404)

        response = self.client.post(
            "/admin/phones",
            headers=headers,
            json=self.admin_phone_payload(),
        )
        self.assertEqual(response.status_code, 201)
        created_phone_id = response.json()["phone_id"]
        self.assertEqual(response.json()["model"], "API Test Phone")

        response = self.client.post(
            "/admin/phones",
            headers=headers,
            json=self.admin_phone_payload(),
        )
        self.assertEqual(response.status_code, 409)

        response = self.client.put(
            f"/admin/phones/{created_phone_id}",
            headers=headers,
            json=self.admin_phone_payload("Updated API Test Phone"),
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["model"], "Updated API Test Phone")

        response = self.client.put(
            "/admin/phones/999999999",
            headers=headers,
            json=self.admin_phone_payload("Missing Phone"),
        )
        self.assertEqual(response.status_code, 404)

        response = self.client.delete(
            f"/admin/phones/{created_phone_id}",
            headers=headers,
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["deleted"], created_phone_id)

        response = self.client.delete("/admin/phones/999999999", headers=headers)
        self.assertEqual(response.status_code, 404)

        response = self.client.post("/admin/logout", headers=headers)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["logged_out"])

        response = self.client.get("/admin/phones", headers=headers)
        self.assertEqual(response.status_code, 401)


if __name__ == "__main__":
    unittest.main()
