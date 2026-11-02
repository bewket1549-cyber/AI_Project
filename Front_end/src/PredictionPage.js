import React, { useEffect, useState } from "react";
import axios from "axios";

const API_URL = process.env.REACT_APP_API_URL || "http://127.0.0.1:8000";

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
    error: "Could not predict this phone. Check the details and try again.",
    predictionRangeNote: "Supported input ranges: price USD {priceMin}–{priceMax}, RAM {ramMin}–{ramMax} GB, storage {storageMin}–{storageMax} GB, battery {batteryMin}–{batteryMax} mAh, and refresh rate {refreshMin}–{refreshMax} Hz.",
    tierPriceNote: "For {tier} phones, the allowed price range is USD {priceMin}–{priceMax}.",
    result: "Random Forest recommendation",
    recommended: "Recommended",
    notRecommended: "Not Recommended",
    confidence: "Random Forest confidence",
    forestPrediction: "Random Forest prediction",
    howItWorksTitle: "How the Random Forest works",
    confidenceNote: "This is the model's predicted-class probability, not a phone quality rating.",
    classProbabilities: "Class probabilities",
    whyResult: "Why did it predict this?",
    noFactors: "No single input differed materially from its typical training-set value; the forest combines multiple fields.",
    forestDecisionWhy: "The final decision comes from the Random Forest; comparisons below show how its probability changes for individual attributes.",
    factorImpact: "{feature} = {value} (overall model importance: {importance}%) changed the Recommended probability {direction} by {impact} percentage points compared with the typical training value ({baseline}).",
    factorNoImpact: "{feature} = {value} (overall model importance: {importance}%) made no measurable change to the Recommended probability compared with the typical training value ({baseline}).",
    trainingLabelRate: "Dataset labels: {rate}% Recommended among {count} training phones {scope}.",
    exactValueScope: "with this exact value",
    priceBandScope: "in this price range",
    raised: "up",
    lowered: "down",
    explanationNote: "A positive change means this value raises the model's estimated Recommended probability versus the typical value; a negative change lowers it. The same value can have a different effect in combination with other attributes. Overall importance is the attribute's share of the forest's impurity-based split importance, not a quality score or user-preference weight. Dataset-label rates are historical associations, not verified quality judgments. These are one-field model what-ifs, not proof of cause; the model learns dataset-provided labels.",
    howItWorks: "The pipeline fills missing numeric values with training-set medians, encodes categories, and converts camera and display specifications into separate TF-IDF word features. Phone model names are not used to predict recommendations. One Random Forest of 200 decision trees estimates probabilities for Recommended and Not Recommended; the class with the higher probability is selected. Confidence is not calibrated certainty or a measure of phone quality.",
    optionsError: "Suggestions could not load; you can still enter the values manually.",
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
    error: "የስልኩን ትንበያ ማዘጋጀት አልተቻለም። መረጃዎቹን አረጋግጠው እንደገና ይሞክሩ።",
    predictionRangeNote: "የተደገፉ የግቤት ክልሎች፦ ዋጋ USD {priceMin}–{priceMax}፣ RAM {ramMin}–{ramMax} GB፣ ማከማቻ {storageMin}–{storageMax} GB፣ ባትሪ {batteryMin}–{batteryMax} mAh እና የማደሻ ፍጥነት {refreshMin}–{refreshMax} Hz።",
    tierPriceNote: "ለ{tier} ስልኮች የተፈቀደው የዋጋ ክልል USD {priceMin}–{priceMax} ነው።",
    result: "የRandom Forest የስልክ ምክር",
    recommended: "ይመከራል",
    notRecommended: "አይመከርም",
    confidence: "የRandom Forest እምነት",
    forestPrediction: "የRandom Forest ትንበያ",
    howItWorksTitle: "Random Forest እንዴት ይሰራል?",
    confidenceNote: "ይህ የሞዴሉ የተመረጠው ውጤት ዕድል ነው፤ የስልኩ ጥራት ውጤት አይደለም።",
    classProbabilities: "የምድብ ዕድሎች",
    whyResult: "ለምን ይህን ውጤት መረጠ?",
    noFactors: "አንድም መረጃ ከስልጠና ዳታው የተለመደ እሴት በትልቅ ልዩነት አልተለየም፤ Random Forest ብዙ መረጃዎችን በአንድነት ይጠቀማል።",
    forestDecisionWhy: "የመጨረሻው ውሳኔ በRandom Forest የተሰጠ ነው፤ ከታች ያሉት ንጽጽሮች እያንዳንዱ መረጃ የሞዴሉን ዕድል እንዴት እንደሚቀይር ያሳያሉ።",
    factorImpact: "{feature} = {value} (አጠቃላይ የሞዴል አስፈላጊነት፦ {importance}%) የሚመከራል ዕድልን ከተለመደው የስልጠና እሴት ({baseline}) ጋር ሲነጻጸር {direction} {impact} በመቶ ነጥብ ቀይሮታል።",
    factorNoImpact: "{feature} = {value} (አጠቃላይ የሞዴል አስፈላጊነት፦ {importance}%) ከተለመደው የስልጠና እሴት ({baseline}) ጋር ሲነጻጸር በሚመከራል ዕድል ላይ ሊለካ የሚችል ለውጥ አላመጣም።",
    trainingLabelRate: "የዳታሴት መለያዎች፦ ከ{count} የስልጠና ስልኮች {rate}% ይመከራል ተብለዋል {scope}።",
    exactValueScope: "በዚህ ትክክለኛ እሴት",
    priceBandScope: "በዚህ የዋጋ ክልል",
    raised: "ከፍ",
    lowered: "ዝቅ",
    explanationNote: "አዎንታዊ ለውጥ ይህ እሴት ከተለመደው እሴት ጋር ሲነጻጸር የሞዴሉን የሚመከራል ዕድል ከፍ እንደሚያደርግ ያሳያል፤ አሉታዊ ለውጥ ደግሞ ዕድሉን ያሳንሳል። አንድ እሴት ከሌሎች መረጃዎች ጋር ባለው ግንኙነት የተለያየ ተፅዕኖ ሊኖረው ይችላል። አጠቃላይ አስፈላጊነት በዛፎቹ የተሰጠውን የንጽጽር አስፈላጊነት ድርሻ ያሳያል፤ የጥራት ወይም የተጠቃሚ ምርጫ ክብደት አይደለም። የዳታሴት መለያ መጠኖች በዳታው ውስጥ ያለ ታሪካዊ ግንኙነት ናቸው እንጂ የስልክ ጥራት የተረጋገጠ ፍርድ አይደሉም። እነዚህ የአንድ መረጃ ምናባዊ ለውጦች ናቸው እንጂ መንስኤን አያረጋግጡም፤ ሞዴሉ በዳታሴት መለያዎች ይማራል።",
    howItWorks: "ሂደቱ የጎደሉ ቁጥራዊ እሴቶችን በስልጠና ዳታ ሚዲያን ይሞላል፣ ምድቦችን ያመሳጥራል፣ የካሜራ እና የስክሪን መግለጫዎችን ወደ TF-IDF ቃላት ይቀይራል። የስልክ ሞዴል ስም ትንበያውን ለማድረግ አይጠቀምም። አንድ Random Forest ከ200 የውሳኔ ዛፎች የተገኙ ዕድሎችን ያሰላል፤ ከፍተኛ ዕድል ያለው ምድብ ይመረጣል። እምነት የስልክ ጥራት መለኪያ ወይም ፍጹም እርግጠኝነት አይደለም።",
    optionsError: "የምርጫ ጥቆማዎች አልተጫኑም፤ መረጃዎቹን በእጅ ማስገባት ይችላሉ።",
  },
};

function PredictionPage({ language, onBack }) {
  const text = labels[language] || labels.en;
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
  const predictionRangeNote = predictionRanges
    ? text.predictionRangeNote
        .replace("{priceMin}", formatRangeValue(predictionRanges.price_usd.minimum))
        .replace("{priceMax}", formatRangeValue(predictionRanges.price_usd.maximum))
        .replace("{ramMin}", formatRangeValue(predictionRanges.ram_gb.minimum))
        .replace("{ramMax}", formatRangeValue(predictionRanges.ram_gb.maximum))
        .replace("{storageMin}", formatRangeValue(predictionRanges.storage_gb.minimum))
        .replace("{storageMax}", formatRangeValue(predictionRanges.storage_gb.maximum))
        .replace("{batteryMin}", formatRangeValue(predictionRanges.battery_mah.minimum))
        .replace("{batteryMax}", formatRangeValue(predictionRanges.battery_mah.maximum))
        .replace("{refreshMin}", formatRangeValue(predictionRanges.refresh_rate_hz.minimum))
        .replace("{refreshMax}", formatRangeValue(predictionRanges.refresh_rate_hz.maximum))
    : "";
  const tierPriceNote = tierPriceRange
    ? text.tierPriceNote
        .replace("{tier}", form.series_tier)
        .replace("{priceMin}", formatRangeValue(tierPriceRange.minimum))
        .replace("{priceMax}", formatRangeValue(tierPriceRange.maximum))
    : "";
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

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResult(null);
    const numericFields = [
      "price_usd",
      "ram_gb",
      "storage_gb",
      "battery_mah",
      "refresh_rate_hz",
    ];
    const payload = { ...form };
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
          <option key={tier} value={tier}>{tier}</option>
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
              {field(
                "price_usd",
                text.price,
                "number",
                [],
                tierPriceRange
                  ? { min: tierPriceRange.minimum, max: tierPriceRange.maximum }
                  : inputRange("price_usd")
              )}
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
            {predictionRangeNote && (
              <p className="prediction-hint">{predictionRangeNote}</p>
            )}
            {tierPriceNote && <p className="prediction-hint">{tierPriceNote}</p>}
            {optionsError && <p className="prediction-hint">{text.optionsError}</p>}
            {error && <p className="error-message" role="alert">{error}</p>}
            <button className="search-button prediction-submit" type="submit" disabled={loading}>
              {loading ? text.predicting : text.predict}
            </button>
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
                <p>{text.forestPrediction}: {result.random_forest_prediction}</p>
                <p>
                  {text.classProbabilities}: {text.recommended}{" "}
                  {result.class_probabilities?.Recommended ?? 0}% ·{" "}
                  {text.notRecommended}{" "}
                  {result.class_probabilities?.["Not Recommended"] ?? 0}%
                </p>
              </div>
              <section className="prediction-explanation">
                <h3>{text.whyResult}</h3>
                <p>{text.forestDecisionWhy}</p>
                {result.explanation_factors?.length ? (
                  <ul>
                    {result.explanation_factors.map((factor) => (
                      <li key={factor.feature}>
                        {(factor.impact_percentage_points === 0
                          ? text.factorNoImpact
                          : text.factorImpact)
                          .replace("{feature}", featureLabels[factor.feature] || factor.feature)
                          .replace("{value}", factor.value)
                          .replace("{baseline}", factor.baseline_value)
                          .replace("{importance}", factor.importance_percentage)
                          .replace(
                            "{direction}",
                            factor.impact_percentage_points > 0 ? text.raised : text.lowered
                          )
                          .replace("{impact}", Math.abs(factor.impact_percentage_points))}
                        {factor.training_label_recommendation_rate !== null &&
                          factor.training_label_recommendation_rate !== undefined && (
                          <span className="prediction-impact-evidence">
                            {" "}
                            {text.trainingLabelRate
                              .replace("{rate}", factor.training_label_recommendation_rate)
                              .replace("{count}", factor.training_label_phone_count)
                              .replace(
                                "{scope}",
                                factor.training_label_scope === "price_band"
                                  ? text.priceBandScope
                                  : text.exactValueScope
                              )}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>{text.noFactors}</p>
                )}
                <p>{text.explanationNote}</p>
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
