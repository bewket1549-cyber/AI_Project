// React state hooks and the HTTP client used for recommendation requests.
import React, { useEffect, useState } from "react";
import axios from "axios";

// Use the configured backend URL, with localhost for development.
const API_URL = process.env.REACT_APP_API_URL || "http://127.0.0.1:8000";

// Keep every form field under the same API key used by the backend request.
const initialForm = {
  model: "",
  brand: "",
  series_tier: "",
  price_usd: "",
  processor: "",
  ram_gb: "",
  storage_gb: "",
  battery_mah: "",
  display_spec: "",
  refresh_rate_hz: "",
  camera_spec: "",
  operating_system: "",
  network_connectivity: "",
  has_fingerprint: "",
  has_face_unlock: "",
};

// Show familiar phone examples beside each tier choice.
const seriesTierExamples = {
  Budget: "Galaxy M/F, Tecno Spark, Redmi A/C",
  "Mid-Range": "Galaxy A, OnePlus Nord, Redmi Note",
  Flagship: "Galaxy S/Ultra, iPhone Pro Max, Xiaomi Ultra",
};

// Keep every user-facing prediction message available in both languages.
const labels = {
  en: {
    back: "Back to home",
    eyebrow: "NEW PHONE PREDICTION",
    title: "Predict a phone recommendation",
    subtitle: "Enter the phone details to get a recommendation.",
    product: "Phone details",
    model: "Phone model",
    brand: "Brand",
    seriesTier: "Series tier",
    price: "Price (USD)",
    processor: "Processor",
    ram: "RAM (GB)",
    storage: "Storage (GB)",
    battery: "Battery (mAh)",
    displaySpec: "Display specification",
    refreshRate: "Refresh rate (Hz)",
    cameraSpec: "Camera specification",
    operatingSystem: "Operating system",
    connectivity: "Network connectivity",
    fingerprint: "Fingerprint sensor",
    faceUnlock: "Face unlock",
    choose: "Choose",
    yes: "Yes",
    no: "No",
    predict: "Get recommendation",
    predicting: "Predicting...",
    clear: "Clear phone details",
    error: "We couldn't generate a recommendation. Review the phone details and try again.",
    priceBelowTierMinimum: "This price is below the typical minimum for {tier} phones and may indicate a counterfeit. Verify the phone and price before continuing. Typical prices start at USD {priceMin}.",
    priceAboveTierMaximum: "This price is above the typical {tier} range. It lowers the recommendation only if it also exceeds the catalog benchmark for similar phones.",
    result: "Random Forest recommendation",
    recommended: "Recommended",
    notRecommended: "Not Recommended",
    confidence: "Recommendation confidence",
    howItWorksTitle: "How the Random Forest works",
    confidenceNote: "Model probability, not a phone quality score.",
    whyResult: "All recommendation factors",
    noFactors: "No factor contributions were available.",
    shapBaseline: "SHAP baseline Recommended probability: {probability}%.",
    shapNote: "Local SHAP contributions work together with this baseline; global importance is a separate model-wide measure.",
    similarPriceBenchmark: "Price benchmark for similar phones: USD {price}.",
    fallbackPriceBenchmark: "No similar phones were found. Using the typical tier benchmark: USD {price}.",
    factorContribution: "{feature} ({value}) {direction} the Recommended probability by {impact} percentage points. Local SHAP contribution; global importance {importance}%.",
    priceFactorContribution: "{feature} ({value}) {direction} the Recommended probability by {impact} percentage points, including the price adjustment. Local SHAP contribution; global importance {importance}%.",
    raises: "Raises",
    lowers: "Lowers",
    neutral: "Does not measurably change",
    howItWorks: "A pipeline encodes the 14 entered phone features and a Random Forest of 200 trees predicts the recommendation. SHAP explains each feature's contribution to this phone's result. If price exceeds the similar-phone benchmark, a separate price adjustment is included in the Price contribution.",
    optionsError: "Suggestions are temporarily unavailable. You can still enter details manually.",
  },
  am: {
    back: "ወደ መነሻ ተመለስ",
    eyebrow: "የአዲስ ስልክ ትንበያ",
    title: "የስልክ ምክር ይተንብዩ",
    subtitle: "የስልኩን መረጃ ያስገቡና ምክር ያግኙ።",
    product: "የስልክ መረጃ",
    model: "የስልክ ሞዴል",
    brand: "ብራንድ",
    seriesTier: "የምርት ደረጃ",
    price: "ዋጋ (USD)",
    processor: "ፕሮሰሰር",
    ram: "RAM (GB)",
    storage: "ማከማቻ (GB)",
    battery: "ባትሪ (mAh)",
    displaySpec: "የስክሪን መግለጫ",
    refreshRate: "የማደሻ ፍጥነት (Hz)",
    cameraSpec: "የካሜራ መግለጫ",
    operatingSystem: "ኦፕሬቲንግ ሲስተም",
    connectivity: "የኔትወርክ ግንኙነት",
    fingerprint: "የጣት አሻራ",
    faceUnlock: "የፊት መክፈቻ",
    choose: "ይምረጡ",
    yes: "አዎ",
    no: "አይ",
    predict: "ምክር ያግኙ",
    predicting: "በመተንበይ ላይ...",
    clear: "የስልክ መረጃውን አጽዳ",
    error: "ምክሩን ማዘጋጀት አልተቻለም። የስልኩን መረጃ አረጋግጠው እንደገና ይሞክሩ።",
    priceBelowTierMinimum: "ይህ ዋጋ ለ{tier} ስልኮች ከተለመደው ዝቅተኛ ዋጋ በታች ነው፤ የሐሰት ምርት ሊሆን ይችላል። ከመቀጠልዎ በፊት ስልኩንና ዋጋውን ያረጋግጡ። የተለመደው ዋጋ USD {priceMin} ይጀምራል።",
    priceAboveTierMaximum: "ይህ ዋጋ ከ{tier} ስልኮች የተለመደ ክልል በላይ ነው። ከተመሳሳይ ስልኮች የካታሎግ መለኪያ ከበለጠ ብቻ ምክሩን ይቀንሳል።",
    result: "የRandom Forest የስልክ ምክር",
    recommended: "ይመከራል",
    notRecommended: "አይመከርም",
    confidence: "የምክር እምነት",
    howItWorksTitle: "Random Forest እንዴት ይሰራል?",
    confidenceNote: "የሞዴሉ ዕድል ነው፤ የስልክ ጥራት መለኪያ አይደለም።",
    whyResult: "ሁሉም የምክር ባህሪያት",
    noFactors: "የባህሪ አስተዋጽኦ አልተገኘም።",
    shapBaseline: "የSHAP መነሻ የሚመከር ዕድል፦ {probability}%።",
    shapNote: "የአካባቢ SHAP አስተዋጽኦዎች ከዚህ መነሻ ጋር ተደምረው ውጤቱን ያብራራሉ፤ አጠቃላይ አስፈላጊነት የተለየ የሞዴል መለኪያ ነው።",
    similarPriceBenchmark: "የተመሳሳይ ስልኮች የዋጋ መለኪያ፦ USD {price}።",
    fallbackPriceBenchmark: "በቂ ተመሳሳይ ስልክ ስላልተገኘ የደረጃው የዋጋ መለኪያ ተጠቅሟል፦ USD {price}።",
    factorContribution: "{feature} ({value}) የሚመከር ዕድልን {direction} {impact} መቶኛ ነጥብ ያስተዋጽኣል። የአካባቢ SHAP አስተዋጽኦ፤ አጠቃላይ አስፈላጊነት {importance}%።",
    priceFactorContribution: "{feature} ({value}) የዋጋ ማስተካከያውን ጨምሮ የሚመከር ዕድልን {direction} {impact} መቶኛ ነጥብ ያስተዋጽኣል። የአካባቢ SHAP አስተዋጽኦ፤ አጠቃላይ አስፈላጊነት {importance}%።",
    raises: "ያሳድጋል",
    lowers: "ያሳንሳል",
    neutral: "የሚለካ ለውጥ አያመጣም",
    howItWorks: "ሂደቱ 14 የስልክ ባህሪያትን ያስተካክላል፤ 200 ዛፎች ያሉት Random Forest ምክሩን ይገምታል። SHAP የእያንዳንዱን ባህሪ በዚህ ስልክ ውጤት ላይ ያለውን አስተዋጽኦ ያብራራል። ዋጋው ከተመሳሳይ ስልኮች መለኪያ ከበለጠ፣ የተለየው የዋጋ ማስተካከያ በዋጋ ባህሪው ውስጥ ይካተታል።",
    optionsError: "ጥቆማዎቹ ለጊዜው አይገኙም። መረጃዎቹን በእጅ ማስገባት ይችላሉ።",
  },
};

function PredictionPage({ language, onBack }) {
  // Manage prediction form state, validation, API submission, and factor explanations.
  const text = labels[language] || labels.en;
  // Convert backend feature names into the labels shown in the selected language.
  // Translate backend feature keys into readable labels for the explanation.
  const featureLabels = {
    Model: text.model,
    Brand: text.brand,
    Series_Tier: text.seriesTier,
    Price_USD: text.price,
    Processor: text.processor,
    RAM_GB: text.ram,
    Storage_GB: text.storage,
    Battery_mAh: text.battery,
    Display_Spec: text.displaySpec,
    Refresh_Rate_Hz: text.refreshRate,
    Camera_Spec: text.cameraSpec,
    OperatingSystem: text.operatingSystem,
    Network_Connectivity: text.connectivity,
    Has_Fingerprint: text.fingerprint,
    Has_Face_Unlock: text.faceUnlock,
  };
  const [form, setForm] = useState(initialForm);
  const [options, setOptions] = useState({});
  const [optionsError, setOptionsError] = useState(false);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const predictionRanges = options.prediction_input_ranges;
  const tierPriceRange = options.prediction_tier_price_ranges?.[form.series_tier];
  const inputRange = (name) => {
    const range = predictionRanges?.[name];
    return range ? { min: range.minimum, max: range.maximum } : {};
  };
  const formatRangeValue = (value) =>
    Number(value).toLocaleString(language === "am" ? "am-ET" : "en-US", {
      maximumFractionDigits: 2,
    });
  const enteredPrice = form.price_usd === "" ? null : Number(form.price_usd);
  // Warn about prices outside the expected tier range before sending a request.
  const priceBelowTierMinimum = tierPriceRange
    && enteredPrice !== null
    && Number.isFinite(enteredPrice)
    && enteredPrice < tierPriceRange.minimum;
  const priceAboveTierMaximum = tierPriceRange
    && enteredPrice !== null
    && Number.isFinite(enteredPrice)
    && enteredPrice > tierPriceRange.maximum;
  useEffect(() => {
    let active = true;
    axios.get(`${API_URL}/phones/options`)
      .then((response) => {
        if (active) setOptions(response.data);
      })
      .catch(() => {
        if (active) setOptionsError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const update = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setError("");
  };

  const clearForm = () => {
    setForm({ ...initialForm });
    setResult(null);
    setError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    if (priceBelowTierMinimum) {
      setResult(null);
      setError(
        text.priceBelowTierMinimum
          .replace("{tier}", form.series_tier)
          .replace("{priceMin}", formatRangeValue(tierPriceRange.minimum))
      );
      return;
    }
    setLoading(true);
    setError("");
    setResult(null);
    // Convert browser text values to numbers for the backend's typed schema.
    const numericFields = [
      "price_usd",
      "ram_gb",
      "storage_gb",
      "battery_mah",
      "refresh_rate_hz",
    ];
    const payload = { ...form };
    // HTML inputs keep numbers as strings; the API schema expects numeric values.
    numericFields.forEach((field) => {
      payload[field] = Number(payload[field]);
    });
    try {
      const response = await axios.post(`${API_URL}/phones/predict-new`, payload);
      setResult(response.data);
    } catch (requestError) {
      const detail = requestError.response?.data?.detail;
      setError(
        typeof detail === "string"
          ? detail
          : Array.isArray(detail)
            ? detail.map((item) => item.msg).filter(Boolean).join(" ")
            : text.error
      );
    } finally {
      setLoading(false);
    }
  };

  // Reuse one input builder so form fields share labels and validation behavior.
  const field = (name, label, type = "text", values = [], extra = {}) => (
    <div className="prediction-field">
      <label htmlFor={`prediction-${name}`}>{label}</label>
      <input
        id={`prediction-${name}`}
        name={name}
        type={type}
        value={form[name]}
        onChange={update}
        required
        list={values.length ? `prediction-options-${name}` : undefined}
        min={type === "number" ? "0" : undefined}
        step={type === "number" ? "any" : undefined}
        {...extra}
      />
      {values.length > 0 && (
        <datalist id={`prediction-options-${name}`}>
          {values.map((value) => <option key={value} value={value} />)}
        </datalist>
      )}
    </div>
  );

  // Build the yes/no controls used for fingerprint and face unlock.
  const select = (name, label) => (
    <div className="prediction-field">
      <label htmlFor={`prediction-${name}`}>{label}</label>
      <select
        id={`prediction-${name}`}
        name={name}
        value={form[name]}
        onChange={update}
        required
      >
        <option value="">{text.choose}</option>
        <option value="Yes">{text.yes}</option>
        <option value="No">{text.no}</option>
      </select>
    </div>
  );

  const seriesTierSelect = () => (
    <div className="prediction-field">
      <label htmlFor="prediction-series_tier">{text.seriesTier}</label>
      <select
        id="prediction-series_tier"
        name="series_tier"
        value={form.series_tier}
        onChange={update}
        required
      >
        <option value="">{text.choose}</option>
        {(options.series_tiers?.length
          ? options.series_tiers
          : ["Budget", "Mid-Range", "Flagship"]
        ).map((tier) => (
          <option key={tier} value={tier}>
            {tier} ({seriesTierExamples[tier]})
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <div className="prediction-screen">
      <header className="topbar">
        <a className="wordmark" href="#prediction" aria-label="Mela home">
          <span className="wordmark-mark">M</span>
          <span>MELA</span>
        </a>
        <button type="button" className="admin-open" onClick={onBack}>{text.back}</button>
      </header>
      <main className={`prediction-content ${language === "am" ? "amharic" : ""}`}>
        <section className="prediction-heading">
          <p className="eyebrow">{text.eyebrow}</p>
          <h1>{text.title}</h1>
          <p>{text.subtitle}</p>
        </section>
        <div className="prediction-scroll-area">
          <form className="prediction-form" onSubmit={submit}>
            <h2>{text.product}</h2>
            <div className="prediction-grid">
              {field("model", text.model)}
              {field("brand", text.brand, "text", options.brands || [])}
              {seriesTierSelect()}
              {field("price_usd", text.price, "number", [], inputRange("price_usd"))}
              {field("processor", text.processor, "text", options.processors || [])}
              {field("ram_gb", text.ram, "number", options.ram_gb || [], inputRange("ram_gb"))}
              {field("storage_gb", text.storage, "number", options.storage_gb || [], inputRange("storage_gb"))}
              {field("battery_mah", text.battery, "number", options.battery_mah || [], inputRange("battery_mah"))}
              {field("display_spec", text.displaySpec, "text", options.display_specs || [])}
              {field("refresh_rate_hz", text.refreshRate, "number", options.refresh_rate_hz || [], inputRange("refresh_rate_hz"))}
              {field("camera_spec", text.cameraSpec, "text", options.camera_specs || [])}
              {field("operating_system", text.operatingSystem, "text", options.operating_systems || [])}
              {field("network_connectivity", text.connectivity, "text", options.network_connectivities || [])}
              {select("has_fingerprint", text.fingerprint)}
              {select("has_face_unlock", text.faceUnlock)}
            </div>
            {priceBelowTierMinimum && (
              <p className="validation-message" role="alert">
                {text.priceBelowTierMinimum
                  .replace("{tier}", form.series_tier)
                  .replace("{priceMin}", formatRangeValue(tierPriceRange.minimum))}
              </p>
            )}
            {priceAboveTierMaximum && (
              <p className="prediction-hint" role="status">
                {text.priceAboveTierMaximum.replace("{tier}", form.series_tier)}
              </p>
            )}
            {optionsError && <p className="prediction-hint">{text.optionsError}</p>}
            {error && <p className="error-message" role="alert">{error}</p>}
            <div className="prediction-form-actions">
              <button className="search-button prediction-submit" type="submit" disabled={loading}>
                {loading ? text.predicting : text.predict}
              </button>
              <button className="clear-button prediction-clear" type="button" onClick={clearForm}>
                {text.clear}
              </button>
            </div>
          </form>

          {result && (
            <section className="prediction-results" aria-live="polite">
              <div className={`prediction-verdict ${result.recommended ? "is-recommended" : "is-not-recommended"}`}>
                <p className="eyebrow">{text.result}</p>
                <h2>
                  <span className={`prediction-label ${result.recommended ? "is-recommended" : "is-not-recommended"}`}>
                    {result.recommended ? text.recommended : text.notRecommended}
                  </span>
                </h2>
                <p>{text.confidence}: {result.confidence}%</p>
                <p>{text.confidenceNote}</p>
                <p>
                  {(result.price_benchmark_source === "similar_phones"
                    ? text.similarPriceBenchmark
                    : text.fallbackPriceBenchmark)
                    .replace("{price}", formatRangeValue(result.price_benchmark_usd))}
                </p>
              </div>
              <section className="prediction-explanation">
                <h3>{text.whyResult}</h3>
                <p>
                  {text.shapBaseline.replace(
                    "{probability}",
                    formatRangeValue(result.explanation_base_recommended_probability)
                  )}
                </p>
                {/* Show each original model field, not transformed encoder columns. */}
                {result.explanation_factors?.length ? (
                  <ul>
                    {result.explanation_factors.map((factor) => {
                      // Use the local contribution for direction; importance is separate context.
                      const contribution = factor.shap_contribution_percentage_points;
                      const direction = contribution > 0
                        ? text.raises
                        : contribution < 0
                          ? text.lowers
                          : text.neutral;
                      const copy = factor.price_adjustment_included
                        ? text.priceFactorContribution
                        : text.factorContribution;
                      return (
                        <li key={factor.feature}>
                          {copy
                            .replace("{feature}", featureLabels[factor.feature] || factor.feature)
                            .replace(
                              "{value}",
                              factor.value === "Yes"
                                ? text.yes
                                : factor.value === "No"
                                  ? text.no
                                  : factor.value
                            )
                            .replace("{direction}", direction)
                            .replace("{impact}", Math.abs(contribution).toFixed(2))
                            .replace("{importance}", factor.importance_percentage)}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p>{text.noFactors}</p>
                )}
                <p>{text.shapNote}</p>
              </section>
              <details className="prediction-explainer">
                <summary>{text.howItWorksTitle}</summary>
                <p>{text.howItWorks}</p>
              </details>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

export default PredictionPage;
