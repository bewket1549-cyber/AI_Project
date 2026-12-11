// React Testing Library helpers, HTTP mocking, and the application under test.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import axios from "axios";
import App from "./App";

jest.mock("axios", () => ({ get: jest.fn(), post: jest.fn() }));

let mockCatalogMaxPrice;
// Each row is [feature, entered value, global importance, local SHAP effect, price rule].
const mockExplanationFactors = [
  ["Price_USD", "299", 6.5, -4.5, true],
  ["Brand", "Example", 8.2, 1.25],
  ["Series_Tier", "Mid-Range", 9.1, 0.75],
  ["Processor", "Snapdragon 7 Gen", 10.4, 0],
  ["RAM_GB", "8", 5.3, 0],
  ["Storage_GB", "128", 4.8, 0],
  ["Battery_mAh", "5000", 3.9, 0],
  ["Display_Spec", "OLED", 7.5, 0],
  ["Refresh_Rate_Hz", "120", 6.1, 0],
  ["Camera_Spec", "50 MP", 8.7, 0],
  ["OperatingSystem", "Android 15", 7.1, 0],
  ["Network_Connectivity", "5G, Wi-Fi", 4.4, 0],
  ["Has_Fingerprint", "Yes", 2.6, 0],
  ["Has_Face_Unlock", "No", 1.4, 0],
].map(([feature, value, importance_percentage, shap_contribution_percentage_points, price_adjustment_included = false]) => ({
  feature,
  value,
  importance_percentage,
  shap_contribution_percentage_points,
  price_adjustment_included,
}));

beforeEach(() => {
  mockCatalogMaxPrice = 1943.4;
  // Return deterministic API responses so these tests focus on UI behavior.
  axios.get.mockImplementation((url) => {
    if (url.endsWith("/admin/status")) {
      return Promise.resolve({ data: { configured: false } });
    }
    if (url.endsWith("/options")) {
      return Promise.resolve({ data: {
          ram_gb: [8],
          storage_gb: [128],
          battery_mah: [5000],
          refresh_rate_hz: [120],
          models: ["Nothing Phone 2a"],
          brands: ["Nothing"],
          series_tiers: ["Budget", "Mid-Range", "Flagship"],
          processors: ["Dimensity 7200 Pro"],
          operating_systems: ["Android v14"],
          specifications: ["5G, Wi-Fi"],
          display_specs: ["6.7 inches, 1084 x 2412 px, 120 Hz Display"],
          camera_specs: ["50 MP + 50 MP Dual Rear & 32 MP Front Camera"],
          network_connectivities: ["Dual Sim, 3G, 4G, 5G, VoLTE, Wi-Fi"],
          has_fingerprint: ["Not listed", "Yes", "No"],
          has_face_unlock: ["Not listed", "Yes", "No"],
          prices: [252.3],
          min_price: 6.83,
          max_price: mockCatalogMaxPrice,
          prediction_input_ranges: {
            price_usd: { minimum: 60, maximum: 10000 },
            ram_gb: { minimum: 2, maximum: 24 },
            storage_gb: { minimum: 32, maximum: 1024 },
            battery_mah: { minimum: 4000, maximum: 6000 },
            refresh_rate_hz: { minimum: 60, maximum: 165 },
          },
          prediction_tier_price_ranges: {
            Budget: { minimum: 60, maximum: 175 },
            "Mid-Range": { minimum: 180, maximum: 600 },
            Flagship: { minimum: 650, maximum: 1500 },
          },
          inr_to_usd_rate: 0.010513,
          exchange_rate_date: "2026-10-27",
      } });
    }
    if (url.endsWith("/phones/popular")) {
      return Promise.resolve({ data: { items: [{
        phone_id: 2,
        model: "Nothing Phone 2a",
        price_usd: 252.3,
        search_count: 5,
        recommendation_score: 88,
      }] } });
    }
    if (url.endsWith("/admin/phones")) {
      return Promise.resolve({ data: { items: [
        { phone_id: 2, model: "Alpha Phone" },
        { phone_id: 3, model: "Old Phone" },
        { phone_id: 1, model: "z Phone" },
      ] } });
    }
    if (url.endsWith("/phones/export/pdf")) {
      return Promise.resolve({ data: new Blob(["%PDF-1.4"]) });
    }
    if (url.endsWith("/pdf")) {
      return Promise.resolve({ data: new Blob(["%PDF-1.4"]) });
    }
    return Promise.resolve({ data: {
          items: [{
            phone_id: 2,
            model: "Nothing Phone 2a",
            operating_system: "Android v14",
            price_inr: 23999,
            price_usd: 252.3,
            rating: 73,
            ram_gb: 8,
            battery_mah: 5000,
            storage: "Unknown",
            storage_gb: 128,
            refresh_rate_hz: 120,
            display_spec: "6.7 inches, 1084 x 2412 px, 120 Hz Display",
            camera_spec: "50 MP + 50 MP Dual Rear & 32 MP Front Camera",
            processor: "Dimensity 7200 Pro",
            specification: "5G, Wi-Fi",
            has_fingerprint: "Not listed",
            has_face_unlock: "Not listed",
            brand: "Example",
            series_tier: "Budget",
            exact_match: true,
            match_score: 100,
            image_search_url: "https://www.google.com/search?tbm=isch&q=Nothing+Phone+2a+8GB+RAM+128GB+storage",
            video_search_url: "https://www.youtube.com/results?search_query=Nothing+Phone+2a+8GB+RAM+128GB+storage",
            gif_search_url: "https://tenor.com/search/Nothing%20Phone%202a%208GB%20RAM%20128GB%20storage-gifs",
          }],
          total: 1,
    } });
  });

  axios.post.mockImplementation((url, payload) => Promise.resolve({
    data: url.endsWith("/rating")
      ? { phone_id: 2, rating: 80, rating_count: 2 }
      : url.endsWith("/recommendation")
      ? {
          phone_id: 2,
          model: "Nothing Phone 2a",
          recommended: true,
          label: "Recommended",
          recommendation_score: 88,
          match_score: 90,
          confidence: 92,
        }
      : url.endsWith("/phones/recommendations")
      ? {
            items: [{
              phone_id: 2,
              model: "Nothing Phone 2a",
              price_usd: 252.3,
              rating: 73,
              ram_gb: 8,
              storage_gb: 128,
              battery_mah: 5000,
              refresh_rate_hz: 120,
              display_spec: "6.7 inches, 1084 x 2412 px, 120 Hz Display",
              camera_spec: "50 MP + 50 MP Dual Rear & 32 MP Front Camera",
              processor: "Dimensity 7200 Pro",
              operating_system: "Android v14",
              recommendation_score: 88,
              match_score: 90,
              predicted_label: "Recommended",
              confidence: 92,
              recommended: true,
            }],
            total: 1,
          }
      : url.endsWith("/phones/predict-new")
        ? {
            recommendation: "Not Recommended",
            recommended: false,
            confidence: 55,
            price_benchmark_usd: 250,
            price_benchmark_source: "similar_phones",
            price_penalty_ratio: 0.8361,
            random_forest_prediction: "Not Recommended",
            random_forest_class_probabilities: { Recommended: 53.8, "Not Recommended": 46.2 },
            class_probabilities: { Recommended: 45, "Not Recommended": 55 },
            explanation_base_recommended_probability: 47.5,
            explanation_factors: mockExplanationFactors,
          }
      : url.endsWith("/admin/login")
      ? { access_token: "admin-session-token" }
      : url.endsWith("/admin/phones")
        ? { phone_id: 4 }
      : { created: true },
  }));
});

const lastPhoneSearchRequest = () =>
  axios.get.mock.calls.filter(([url]) => url.endsWith("/phones")).at(-1);

test("records anonymous search-interest totals and displays popular phones without a filter", async () => {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Find my phone" }));

  expect(await screen.findByRole("heading", { name: "Most searched phones" })).toBeInTheDocument();
  fireEvent.click(await screen.findByRole("button", { name: /Nothing Phone 2a/ }));
  await waitFor(() => {
    expect(axios.get).toHaveBeenCalledWith(
      expect.stringContaining("/phones"),
      expect.objectContaining({ params: expect.objectContaining({ model: "Nothing Phone 2a" }) })
    );
  });
  expect(axios.post).toHaveBeenCalledWith(
    expect.stringContaining("/phones/search-interest"),
    { model: "Nothing Phone 2a" }
  );
});

test("admin signup checks that both passwords match", async () => {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Admin" }));
  await screen.findByRole("heading", { name: "Create the admin account" });
  fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Catalog Admin" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "admin@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "strong-admin-password" } });
  fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "a-different-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign up" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("Passwords do not match.");
  expect(axios.post).not.toHaveBeenCalledWith(
    expect.stringContaining("/admin/signup"),
    expect.anything()
  );
});

test("welcome opens either the phone finder or the new-phone prediction page", async () => {
  render(<App />);

  expect(screen.getByRole("heading", { name: "Find the phone that fits your life." })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Predict a new phone" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Find my phone" }));
  expect(await screen.findByRole("heading", { name: "Nothing Phone 2a" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Back to home" })).toBeInTheDocument();
  expect(screen.queryByText("2024 source catalog")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Back to home" }));
  expect(await screen.findByRole("heading", { name: "Find the phone that fits your life." })).toBeInTheDocument();
});

test("new-phone prediction explains the Random Forest result and confidence", async () => {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Predict a new phone" }));
  expect(await screen.findByRole("heading", { name: "Predict a phone recommendation" })).toBeInTheDocument();
  expect(document.querySelector(".prediction-heading").parentElement)
    .toContainElement(document.querySelector(".prediction-scroll-area"));
  expect(document.querySelector(".prediction-scroll-area"))
    .toContainElement(screen.getByRole("heading", { name: "Phone details" }));
  expect(document.querySelector(".prediction-heading"))
    .not.toContainElement(document.querySelector(".prediction-scroll-area"));

  const values = {
    "Phone model": "Example Phone X",
    Brand: "Example",
    "Series tier": "Mid-Range",
    "Price (USD)": "299",
    Processor: "Snapdragon 7 Gen",
    "RAM (GB)": "8",
    "Storage (GB)": "128",
    "Battery (mAh)": "5000",
    "Display specification": "6.7 inches, 1084 x 2412 px, 120 Hz Display",
    "Refresh rate (Hz)": "120",
    "Camera specification": "50 MP + 50 MP Dual Rear & 32 MP Front Camera",
    "Operating system": "Android 15",
    "Network connectivity": "Dual Sim, 4G, 5G, Wi-Fi",
  };
  expect(screen.queryByLabelText("Rating")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Display specification")).toBeInTheDocument();
  expect(screen.getByLabelText("Camera specification")).toBeInTheDocument();
  Object.entries(values).forEach(([label, value]) => {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  });
  expect(screen.getByLabelText("Price (USD)")).toHaveAttribute("min", "60");
  expect(screen.getByLabelText("Price (USD)")).toHaveAttribute("max", "10000");
  expect(screen.getByLabelText("RAM (GB)")).toHaveAttribute("min", "2");
  fireEvent.change(screen.getByLabelText("Price (USD)"), { target: { value: "-1" } });
  expect(screen.getByLabelText("Price (USD)").validity.rangeUnderflow).toBe(true);
  fireEvent.change(screen.getByLabelText("Price (USD)"), { target: { value: "299" } });
  expect(screen.queryByText("Typical Mid-Range phone prices range from USD 180 to 600.")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Fingerprint sensor"), { target: { value: "Yes" } });
  fireEvent.change(screen.getByLabelText("Face unlock"), { target: { value: "No" } });
  fireEvent.click(screen.getByRole("button", { name: "Get recommendation" }));

  expect(await screen.findByRole("heading", { name: "Not Recommended" })).toBeInTheDocument();
  expect(screen.queryByText(/accuracy|precision/i)).not.toBeInTheDocument();
  expect(axios.get).not.toHaveBeenCalledWith(expect.stringContaining("/model/metrics"));
  expect(screen.getByText("Recommendation confidence: 55%")).toBeInTheDocument();
  expect(screen.getByText("SHAP baseline Recommended probability: 47.5%.")).toBeInTheDocument();
  expect(screen.getByText(/Price \(USD\) \(299\) Lowers the Recommended probability by 4.50 percentage points, including the price adjustment\. Local SHAP contribution; global importance 6.5%\./)).toBeInTheDocument();
  expect(screen.getByText(/Local SHAP contributions work together with this baseline/)).toBeInTheDocument();
  expect(document.querySelectorAll(".prediction-explanation li")).toHaveLength(14);
  expect(screen.queryByText(/Random Forest probabilities before price adjustment/)).not.toBeInTheDocument();
  expect(screen.getByText("How the Random Forest works")).toBeInTheDocument();
  expect(screen.queryByText(/closest phones/)).not.toBeInTheDocument();
  expect(screen.queryByText(/test scores/)).not.toBeInTheDocument();
  expect(document.querySelector(".prediction-label")).toHaveClass("is-not-recommended");
  expect(axios.post).toHaveBeenCalledWith(
    expect.stringContaining("/phones/predict-new"),
    expect.objectContaining({
      model: "Example Phone X",
      brand: "Example",
      series_tier: "Mid-Range",
      price_usd: 299,
      ram_gb: 8,
      storage_gb: 128,
      battery_mah: 5000,
      refresh_rate_hz: 120,
      display_spec: "6.7 inches, 1084 x 2412 px, 120 Hz Display",
      camera_spec: "50 MP + 50 MP Dual Rear & 32 MP Front Camera",
      processor: "Snapdragon 7 Gen",
      operating_system: "Android 15",
      network_connectivity: "Dual Sim, 4G, 5G, Wi-Fi",
      has_fingerprint: "Yes",
      has_face_unlock: "No",
    })
  );
  const predictionPayload = axios.post.mock.calls.find(([url]) =>
    url.endsWith("/phones/predict-new")
  )[1];
  ["market", "display_size_inches", "main_camera_mp"].forEach((field) => {
    expect(predictionPayload).not.toHaveProperty(field);
  });
  expect(predictionPayload).not.toHaveProperty("rating");
  fireEvent.click(screen.getByRole("button", { name: "Clear phone details" }));
  expect(screen.getByLabelText("Phone model")).toHaveValue("");
  expect(screen.queryByRole("heading", { name: "Not Recommended" })).not.toBeInTheDocument();
});

test("low-spec prediction results are explained by the Random Forest", async () => {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Predict a new phone" }));
  await screen.findByRole("heading", { name: "Predict a phone recommendation" });
  await waitFor(() => {
    expect(screen.getByLabelText("Price (USD)")).toHaveAttribute("min", "60");
    expect(screen.getByLabelText("Price (USD)")).toHaveAttribute("max", "10000");
  });
  expect(screen.queryByText(/Supported input ranges/)).not.toBeInTheDocument();
  const values = {
    "Phone model": "Low Spec Phone",
    Brand: "Example",
    "Series tier": "Budget",
    "Price (USD)": "100",
    Processor: "Basic processor",
    "RAM (GB)": "4",
    "Storage (GB)": "64",
    "Battery (mAh)": "4000",
    "Display specification": "6.1 inch LCD",
    "Refresh rate (Hz)": "60",
    "Camera specification": "13 MP",
    "Operating system": "Android",
    "Network connectivity": "4G",
  };
  Object.entries(values).forEach(([label, value]) => {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  });
  expect(screen.getByLabelText("Price (USD)")).toHaveAttribute("min", "60");
  expect(screen.getByLabelText("Price (USD)")).toHaveAttribute("max", "10000");
  fireEvent.change(screen.getByLabelText("Fingerprint sensor"), { target: { value: "No" } });
  fireEvent.change(screen.getByLabelText("Face unlock"), { target: { value: "No" } });
  expect(document.querySelector(".prediction-form").checkValidity()).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Get recommendation" }));
  await waitFor(() => {
    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining("/phones/predict-new"),
      expect.objectContaining({ ram_gb: 4, storage_gb: 64 }),
    );
  });
  const predictionCallIndex = axios.post.mock.calls.findIndex(([url]) =>
    url.endsWith("/phones/predict-new")
  );
  const predictionResponse = await axios.post.mock.results[predictionCallIndex].value;
  expect(predictionResponse.data).not.toHaveProperty("safeguards_applied");

  expect(await screen.findByRole("heading", { name: "Not Recommended" })).toBeInTheDocument();
  expect(screen.queryByText(/prediction before price adjustment/)).not.toBeInTheDocument();
  expect(screen.getByText(/SHAP baseline Recommended probability/)).toBeInTheDocument();
  expect(document.querySelectorAll(".prediction-explanation li")).toHaveLength(14);
  expect(screen.queryByText(/minimum/)).not.toBeInTheDocument();
});

test("series-tier pricing warns below the minimum and explains higher-price penalties", async () => {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Predict a new phone" }));
  await screen.findByRole("heading", { name: "Predict a phone recommendation" });

  fireEvent.change(screen.getByLabelText("Series tier"), {
    target: { value: "Mid-Range" },
  });
  fireEvent.change(screen.getByLabelText("Price (USD)"), {
    target: { value: "100" },
  });
  expect(screen.getByRole("alert")).toHaveTextContent(
    "This price is below the typical minimum for Mid-Range phones and may indicate a counterfeit."
  );
  expect(screen.getByRole("option", {
    name: "Mid-Range (Galaxy A, OnePlus Nord, Redmi Note)",
  })).toBeInTheDocument();
  expect(screen.getByRole("option", {
    name: "Flagship (Galaxy S/Ultra, iPhone Pro Max, Xiaomi Ultra)",
  })).toBeInTheDocument();
  expect(screen.getByLabelText("Series tier").closest(".prediction-field"))
    .not.toHaveTextContent(/Flagship \(3:/);

  fireEvent.change(screen.getByLabelText("Price (USD)"), {
    target: { value: "700" },
  });
  expect(screen.getByRole("status")).toHaveTextContent(
    "This price is above the typical Mid-Range range. It lowers the recommendation only if it also exceeds the catalog benchmark for similar phones."
  );
});

test("admin link is available on the welcome page", async () => {
  render(<App />);

  fireEvent.click(screen.getByRole("button", { name: "Admin" }));
  expect(await screen.findByRole("heading", { name: "Create the admin account" })).toBeInTheDocument();
  expect(screen.getByLabelText("Password")).toHaveAttribute("minLength", "8");
  expect(screen.getByLabelText("Confirm password")).toHaveAttribute("minLength", "8");
});

test("first admin signs up, then signs in to manage the catalog", async () => {
  render(<App />);

  fireEvent.click(screen.getByRole("button", { name: "Admin" }));
  expect(await screen.findByRole("heading", { name: "Create the admin account" })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Catalog Admin" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "admin@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "strong-admin-password" } });
  fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "strong-admin-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign up" }));

  expect(await screen.findByRole("heading", { name: "Sign in to manage the catalog" })).toBeInTheDocument();
  expect(axios.post).toHaveBeenCalledWith(
    expect.stringContaining("/admin/signup"),
    { full_name: "Catalog Admin", email: "admin@example.com", password: "strong-admin-password" }
  );
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "strong-admin-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("heading", { name: "Manage smartphones" })).toBeInTheDocument();
  expect(await screen.findByText("3 catalog entries")).toBeInTheDocument();
  const phoneOptions = screen.getByRole("listbox").options;
  expect(phoneOptions[1].textContent).toContain("Alpha Phone");
  expect(phoneOptions[2].textContent).toContain("Old Phone");
  expect(phoneOptions[3].textContent).toContain("z Phone");
  expect(screen.queryByText(/Date added/)).not.toBeInTheDocument();
  expect(axios.post).toHaveBeenCalledWith(
    expect.stringContaining("/admin/login"),
    { email: "admin@example.com", password: "strong-admin-password" }
  );
});

test("adding a phone refreshes the finder price range", async () => {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Admin" }));
  await screen.findByRole("heading", { name: "Create the admin account" });
  fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Catalog Admin" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "admin@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "strong-admin-password" } });
  fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "strong-admin-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
  await screen.findByRole("heading", { name: "Sign in to manage the catalog" });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "strong-admin-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await screen.findByRole("heading", { name: "Manage smartphones" });
  fireEvent.click(screen.getByRole("button", { name: "Add phone" }));
  expect(screen.getByRole("heading", { name: "Find a phone" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Add a new phone" })).toBeInTheDocument();
  expect(screen.getByLabelText("Search by model")).toBeInTheDocument();
  expect(screen.queryByLabelText("RAM / storage description")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Battery and charging description")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Display description")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Condition")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Touchscreen")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Fingerprint sensor")).toHaveValue("Not listed");
  expect(screen.getByLabelText("Face unlock")).toHaveValue("Not listed");
  expect(screen.queryByLabelText("Rating (0-100)")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Memory / card support")).not.toBeInTheDocument();
  expect(screen.getByRole("option", {
    name: "Flagship (Galaxy S/Ultra, iPhone Pro Max, Xiaomi Ultra)",
  })).toBeInTheDocument();
  expect(document.querySelector(".admin-content")).toHaveClass("admin-content-authenticated");
  expect(document.querySelector(".admin-form")).toBeInTheDocument();
  expect(screen.getByLabelText("Price (USD)")).toHaveAttribute("min", "0.01");
  expect(screen.getByLabelText("RAM (GB)")).toHaveAttribute("min", "1");
  fireEvent.change(screen.getByLabelText("Model"), { target: { value: "temporary" } });
  fireEvent.change(screen.getByLabelText("Price (USD)"), { target: { value: "-10" } });
  expect(screen.getByLabelText("Price (USD)").validity.rangeUnderflow).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Clear form" }));
  expect(screen.getByLabelText("Model")).toHaveValue("");
  expect(screen.getByLabelText("Price (USD)")).toHaveValue(null);
  expect(screen.getByLabelText("Series tier")).toHaveValue("Budget");

  const newPhone = {
    Model: "New Price Phone",
    Brand: "Example",
    "Series tier": "Budget",
    "Price (USD)": "2400",
    Processor: "Example processor",
    "Operating system": "Android",
    "RAM (GB)": "12",
    "Storage (GB)": "256",
    "Battery (mAh)": "5000",
    "Display specification": "6.7 inches, OLED, 120 Hz",
    "Refresh rate (Hz)": "120",
    "Camera description": "50 MP dual camera",
  };
  Object.entries(newPhone).forEach(([label, value]) => {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  });
  mockCatalogMaxPrice = 2400;
  fireEvent.click(screen.getByRole("button", { name: "Create phone" }));

  expect(await screen.findByRole("status")).toHaveTextContent("Phone added to the catalog.");
  expect(axios.post).toHaveBeenCalledWith(
    expect.stringContaining("/admin/phones"),
    expect.objectContaining({
      has_fingerprint: "Not listed",
      has_face_unlock: "Not listed",
    }),
    expect.objectContaining({ headers: { "X-Admin-Token": "admin-session-token" } })
  );
  const newPhonePayload = axios.post.mock.calls.find(([url]) => url.endsWith("/admin/phones"))[1];
  expect(newPhonePayload).not.toHaveProperty("rating");
  expect(newPhonePayload).not.toHaveProperty("memory");
  expect(newPhonePayload).not.toHaveProperty("condition");
  expect(newPhonePayload).not.toHaveProperty("touchscreen");
  expect(newPhonePayload).not.toHaveProperty("data_source");
  await waitFor(() => {
    expect(axios.get.mock.calls.filter(([url]) => url.endsWith("/phones/options"))).toHaveLength(2);
  });
  fireEvent.click(screen.getByRole("button", { name: "Phone finder" }));
  expect(await screen.findByRole("button", { name: "Show lowest-priced phones: USD 6.83" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Show highest-priced phones: USD 2,400" })).toBeInTheDocument();
});

test("admin signup and sign-in forms can switch to Amharic", async () => {
  render(<App />);

  fireEvent.click(screen.getByRole("button", { name: "Admin" }));
  expect(await screen.findByRole("heading", { name: "Create the admin account" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "አማ" }));
  expect(await screen.findByRole("heading", { name: "የአስተዳዳሪ መለያ ይፍጠሩ" })).toBeInTheDocument();
  expect(screen.getByLabelText("የይለፍ ቃል")).toHaveAttribute("minLength", "8");
  expect(screen.getByLabelText("የይለፍ ቃሉን ያረጋግጡ")).toHaveAttribute("minLength", "8");
});

test("renders phone matches and switches to Amharic", async () => {
  render(<App />);

  fireEvent.click(screen.getByRole("button", { name: "Find my phone" }));
  expect(await screen.findByRole("heading", { name: "Nothing Phone 2a" })).toBeInTheDocument();
  expect(within(screen.getByRole("article")).getByText("$252.30")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Images" })).toHaveAttribute(
    "href",
    expect.stringContaining("Nothing+Phone+2a+8GB+RAM+128GB+storage")
  );
  expect(screen.getByRole("link", { name: "Videos" })).toHaveAttribute("href", expect.stringContaining("youtube.com"));
  expect(screen.getByRole("link", { name: "GIFs" })).toHaveAttribute("href", expect.stringContaining("tenor.com"));
  expect(within(screen.getByRole("article")).getByText("128 GB", { selector: "strong" })).toBeInTheDocument();
  fireEvent.click(screen.getByText("More phone details"));
  expect(screen.queryByText(/classification/i)).not.toBeInTheDocument();
  expect(screen.queryByText("Record source")).not.toBeInTheDocument();
  expect(screen.queryByText("Condition")).not.toBeInTheDocument();
  expect(screen.queryByText("Touchscreen")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "አማ" }));

  expect(screen.getByRole("heading", { name: "ቀጣዩን ስልክዎን ያግኙ" })).toBeInTheDocument();
  expect(screen.queryByLabelText("ከፍተኛ በጀት (USD)")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /በዝቅተኛ ዋጋ ያሉ ስልኮችን አሳይ/ })).toBeInTheDocument();
});

test("unified search combines user-entered attributes in a single request", async () => {
  render(<App />);

  fireEvent.click(screen.getByRole("button", { name: "Find my phone" }));
  await screen.findByRole("heading", { name: "Nothing Phone 2a" });
  fireEvent.change(screen.getByLabelText("RAM"), { target: { value: "8" } });
  fireEvent.click(screen.getByRole("button", { name: "Find matching phones" }));

  expect(await screen.findByRole("heading", { name: "Nothing Phone 2a" })).toBeInTheDocument();
  const [, request] = lastPhoneSearchRequest();
  expect(request.params.ram_gb).toBe("8");
  expect(request.params).not.toHaveProperty("max_price");
  expect(screen.getByText("Exact Match")).toBeInTheDocument();
});

test("unified search keeps advanced filters collapsed and supports specifications", async () => {
  render(<App />);

  fireEvent.click(screen.getByRole("button", { name: "Find my phone" }));
  await screen.findByRole("heading", { name: "Nothing Phone 2a" });
  const moreSpecifications = screen.getByText("More specifications");
  expect(moreSpecifications.closest("details")).not.toHaveAttribute("open");
  expect(screen.getByLabelText("Battery (mAh)")).not.toBeVisible();
  fireEvent.click(moreSpecifications);
  expect(screen.getByLabelText("Battery (mAh)")).toBeVisible();
  expect(screen.getByRole("button", { name: "Find matching phones" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Clear filters" })).toBeVisible();
  fireEvent.change(screen.getByLabelText("RAM"), { target: { value: "8" } });
  fireEvent.click(screen.getByRole("button", { name: "Find matching phones" }));

  await screen.findByRole("heading", { name: "Nothing Phone 2a" });
  const [, request] = lastPhoneSearchRequest();
  expect(request.params).toMatchObject({ ram_gb: "8" });
  expect(request.params).not.toHaveProperty("max_price");
  expect(request.params).not.toHaveProperty("min_price");
});

test("the attribute search does not show a maximum-budget editor", async () => {
  render(<App />);

  fireEvent.click(screen.getByRole("button", { name: "Find my phone" }));
  await screen.findByRole("heading", { name: "Nothing Phone 2a" });
  expect(screen.queryByLabelText("Maximum budget (USD)")).not.toBeInTheDocument();
});

test("clicking the lowest-price button sorts the catalog from cheapest to most expensive", async () => {
  render(<App />);

  fireEvent.click(screen.getByRole("button", { name: "Find my phone" }));
  await screen.findByRole("heading", { name: "Nothing Phone 2a" });
  fireEvent.click(screen.getByRole("button", { name: "Show lowest-priced phones: USD 6.83" }));

  await screen.findByRole("heading", { name: "Nothing Phone 2a" });
  const [, request] = lastPhoneSearchRequest();
  expect(request.params.sort).toBe("price_asc");
  expect(request.params).not.toHaveProperty("max_price");
  expect(request.params).not.toHaveProperty("min_price");
});

test("clicking the highest-price button sorts the catalog from most expensive to cheapest", async () => {
  render(<App />);

  fireEvent.click(screen.getByRole("button", { name: "Find my phone" }));
  await screen.findByRole("heading", { name: "Nothing Phone 2a" });
  fireEvent.click(screen.getByRole("button", { name: "Show highest-priced phones: USD 1,943.4" }));

  await screen.findByRole("heading", { name: "Nothing Phone 2a" });
  const [, request] = lastPhoneSearchRequest();
  expect(request.params.sort).toBe("price_desc");
  expect(request.params).not.toHaveProperty("max_price");
  expect(request.params).not.toHaveProperty("min_price");
});

test("unified search allows an empty query to show the full catalog", async () => {
  render(<App />);

  fireEvent.click(screen.getByRole("button", { name: "Find my phone" }));
  await screen.findByRole("heading", { name: "Nothing Phone 2a" });
  const initialRequestCount = axios.get.mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "Find matching phones" }));

  await waitFor(() => expect(axios.get).toHaveBeenCalledTimes(initialRequestCount + 1));
  expect(lastPhoneSearchRequest()[1].params).toEqual({ limit: 24, offset: 0 });
});

test("downloads a PDF for the currently selected search filters", async () => {
  const createObjectUrl = jest.fn(() => "blob:catalog");
  const revokeObjectUrl = jest.fn();
  const clickLink = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  window.URL.createObjectURL = createObjectUrl;
  window.URL.revokeObjectURL = revokeObjectUrl;
  render(<App />);

  fireEvent.click(screen.getByRole("button", { name: "Find my phone" }));
  await screen.findByRole("heading", { name: "Nothing Phone 2a" });
  fireEvent.click(screen.getByRole("button", { name: "Download results as PDF" }));

  await waitFor(() => expect(createObjectUrl).toHaveBeenCalled());
  expect(axios.get).toHaveBeenCalledWith(
    expect.stringContaining("/phones/export/pdf"),
    { params: {}, responseType: "blob" }
  );
  expect(clickLink).toHaveBeenCalled();
  expect(revokeObjectUrl).toHaveBeenCalledWith("blob:catalog");
  clickLink.mockRestore();
});

test("downloads a separate PDF for an individual phone", async () => {
  const createObjectUrl = jest.fn(() => "blob:phone");
  const clickLink = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  window.URL.createObjectURL = createObjectUrl;
  window.URL.revokeObjectURL = jest.fn();
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Find my phone" }));
  await screen.findByRole("heading", { name: "Nothing Phone 2a" });
  fireEvent.click(screen.getByRole("button", { name: "Download phone PDF" }));

  await waitFor(() => expect(createObjectUrl).toHaveBeenCalled());
  expect(axios.get).toHaveBeenCalledWith(
    expect.stringContaining("/phones/2/pdf"),
    { params: undefined, responseType: "blob" }
  );
  expect(clickLink).toHaveBeenCalled();
  clickLink.mockRestore();
});

test("finder keeps clear filters and per-phone recommendations without a sidebar recommendations button", async () => {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Find my phone" }));
  await screen.findByRole("heading", { name: "Nothing Phone 2a" });
  expect(screen.queryByRole("button", { name: "Get AI recommendations" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Clear filters" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Get AI Recommendation" })).toBeInTheDocument();
});

test("matching phone cards accept ratings and display the updated average", async () => {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Find my phone" }));
  await screen.findByRole("heading", { name: "Nothing Phone 2a" });

  fireEvent.change(screen.getByLabelText("Rate this phone (0-100)"), {
    target: { value: "80" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Submit rating" }));

  expect(await screen.findByText("Average: 80.0/100")).toBeInTheDocument();
  expect(axios.post).toHaveBeenCalledWith(
    expect.stringContaining("/phones/2/rating"),
    { rating: 80 }
  );
});

test("each phone card opens a detailed AI recommendation modal", async () => {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Find my phone" }));
  await screen.findByRole("heading", { name: "Nothing Phone 2a" });
  fireEvent.click(screen.getByRole("button", { name: "Get AI Recommendation" }));

  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByText("Recommended")).toBeInTheDocument();
  expect(within(dialog).getByText("Model confidence")).toBeInTheDocument();
  expect(within(dialog).queryByText(/Recommended due to/)).not.toBeInTheDocument();
  expect(axios.post).toHaveBeenCalledWith(
    expect.stringContaining("/phones/2/recommendation"),
    {}
  );
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
