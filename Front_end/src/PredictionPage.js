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

const seriesTierExamples = {
  Budget: "Galaxy M/F, Tecno Spark, Redmi A/C",
  "Mid-Range": "Galaxy A, OnePlus Nord, Redmi Note",
  Flagship: "Galaxy S/Ultra, iPhone Pro Max, Xiaomi Ultra",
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
    clear: "Clear phone details",
    error: "We couldn't generate a recommendation. Review the phone details and try again.",
    predictionRangeNote: "Supported input ranges: price USD {priceMin}–{priceMax}, RAM {ramMin}–{ramMax} GB, storage {storageMin}–{storageMax} GB, battery {batteryMin}–{batteryMax} mAh, and refresh rate {refreshMin}–{refreshMax} Hz.",
    tierPriceNote: "Typical {tier} phone prices range from USD {priceMin} to {priceMax}.",
    priceBelowTierMinimum: "This price is below the typical minimum for {tier} phones and may indicate a counterfeit. Verify the phone and price before continuing. Typical prices start at USD {priceMin}.",
    priceAboveTierMaximum: "This price is above the typical {tier} range. It lowers the recommendation only if it also exceeds the catalog benchmark for similar phones.",
    result: "Random Forest recommendation",
    recommended: "Recommended",
    notRecommended: "Not Recommended",
    confidence: "Recommendation confidence",
    forestPrediction: "Random Forest prediction before price adjustment",
    howItWorksTitle: "How the Random Forest works",
    confidenceNote: "This is the higher class probability after any price adjustment. It is not calibrated certainty or a phone quality rating.",
    classProbabilities: "Final class probabilities",
    whyResult: "Why did it predict this?",
    noFactors: "No individual detail measurably changed the recommendation compared with its typical training value. The model considers all details together.",
    forestDecisionWhy: "When the entered price exceeds the benchmark for similar phones, the Random Forest's Recommended probability is multiplied by benchmark price / entered price. If no close matches are available, the selected tier's typical maximum is used.",
    similarPriceBenchmark: "Price benchmark for similar phones: USD {price}.",
    fallbackPriceBenchmark: "No similar phones were found. Using the typical tier benchmark: USD {price}.",
    pricePenalty: "Recommendation probability retained after price adjustment: {ratio}%.",
    factorImpact: "{feature} = {value} (overall model importance: {importance}%) changed the Recommended probability {direction} by {impact} percentage points compared with the typical training value ({baseline}).",
    priceFactorImpact: "{feature} = {value} (overall model importance: {importance}%) changed the Recommended probability {direction} by {impact} percentage points compared with the typical training value ({baseline}), including the price adjustment.",
    factorNoImpact: "{feature} = {value} (overall model importance: {importance}%) changed the Recommended probability by less than 0.01 percentage points compared with the typical training value ({baseline}).",
    priceFactorNoImpact: "{feature} = {value} (overall model importance: {importance}%) changed the Recommended probability by less than 0.01 percentage points compared with the typical training value ({baseline}), including the price adjustment.",
    trainingLabelRate: "Dataset labels: {rate}% Recommended among {count} training phones {scope}.",
    exactValueScope: "with this exact value",
    priceBandScope: "in this price range",
    raised: "up",
    lowered: "down",
    outsideTrainingRange: "No training phones fall within this price range, so no historical label rate is shown.",
    explanationNote: "Each bullet compares one input with its typical training value while holding the other entered details and the price benchmark fixed. A positive change raises the Recommended probability; a negative change lowers it. These comparisons describe model behavior, not causes or verified phone quality. Overall model importance describes the feature's contribution to tree splits, not the direction or size of its effect here. Dataset label rates are historical associations, not quality judgments.",
    howItWorks: "The pipeline fills missing numeric values with training-set medians, encodes categories, and converts camera and display specifications into separate TF-IDF word features. Phone model names are not used to predict recommendations. A Random Forest of 200 decision trees produces the initial class probabilities. The price benchmark is the median price of up to five catalog phones with similar submitted specifications; if no close matches exist, the selected tier's typical maximum is used. When price exceeds the benchmark, the initial Recommended probability is multiplied by benchmark price / entered price, and Not Recommended becomes the remainder. The final recommendation uses these adjusted probabilities. Displayed confidence is their maximum and is not calibrated certainty or a phone quality score.",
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
    predictionRangeNote: "የተደገፉ የግቤት ክልሎች፦ ዋጋ USD {priceMin}–{priceMax}፣ RAM {ramMin}–{ramMax} GB፣ ማከማቻ {storageMin}–{storageMax} GB፣ ባትሪ {batteryMin}–{batteryMax} mAh እና የማደሻ ፍጥነት {refreshMin}–{refreshMax} Hz።",
    tierPriceNote: "የ{tier} ስልኮች የተለመደ ዋጋ USD {priceMin} እስከ {priceMax} ነው።",
    priceBelowTierMinimum: "ይህ ዋጋ ለ{tier} ስልኮች ከተለመደው ዝቅተኛ ዋጋ በታች ነው፤ የሐሰት ምርት ሊሆን ይችላል። ከመቀጠልዎ በፊት ስልኩንና ዋጋውን ያረጋግጡ። የተለመደው ዋጋ USD {priceMin} ይጀምራል።",
    priceAboveTierMaximum: "ይህ ዋጋ ከ{tier} ስልኮች የተለመደ ክልል በላይ ነው። ከተመሳሳይ ስልኮች የካታሎግ መለኪያ ከበለጠ ብቻ ምክሩን ይቀንሳል።",
    result: "የRandom Forest የስልክ ምክር",
    recommended: "ይመከራል",
    notRecommended: "አይመከርም",
    confidence: "የምክር እምነት",
    forestPrediction: "የዋጋ ማስተካከያ ከመደረጉ በፊት የRandom Forest ትንበያ",
    howItWorksTitle: "Random Forest እንዴት ይሰራል?",
    confidenceNote: "ይህ ከማንኛውም የዋጋ ማስተካከያ በኋላ ከሁለቱ የምድብ ዕድሎች ከፍተኛው ነው። የተረጋገጠ እርግጠኝነት ወይም የስልክ ጥራት መለኪያ አይደለም።",
    classProbabilities: "የመጨረሻ የምድብ ዕድሎች",
    similarPriceBenchmark: "ተመሳሳይ መግለጫ ያላቸው ስልኮች የካታሎግ ዋጋ፦ USD {price}።",
    fallbackPriceBenchmark: "በቂ ተመሳሳይ ስልክ ስላልተገኘ የደረጃው የዋጋ መለኪያ ተጠቅሟል፦ USD {price}።",
    pricePenalty: "ከዋጋ ማስተካከያ በኋላ የቀረው የሚመከራል ዕድል፦ {ratio}%.",
    factorImpact: "{feature} = {value} (የሞዴሉ አጠቃላይ አስፈላጊነት፦ {importance}%) የሚመከራል ዕድልን ከተለመደው የስልጠና እሴት ({baseline}) ጋር ሲነጻጸር {direction} {impact} በመቶ ነጥብ ቀይሮታል።",
    priceFactorImpact: "{feature} = {value} (የሞዴሉ አጠቃላይ አስፈላጊነት፦ {importance}%) የሚመከራል ዕድልን ከተለመደው የስልጠና እሴት ({baseline}) ጋር ሲነጻጸር {direction} {impact} በመቶ ነጥብ ቀይሮታል፤ የዋጋ ማስተካከያውንም ያካትታል።",
    factorNoImpact: "{feature} = {value} (የሞዴሉ አጠቃላይ አስፈላጊነት፦ {importance}%) ከተለመደው የስልጠና እሴት ({baseline}) ጋር ሲነጻጸር ከ0.01 በመቶ ነጥብ ያነሰ ለውጥ አሳይቷል።",
    priceFactorNoImpact: "{feature} = {value} (የሞዴሉ አጠቃላይ አስፈላጊነት፦ {importance}%) ከተለመደው የስልጠና እሴት ({baseline}) ጋር ሲነጻጸር ከ0.01 በመቶ ነጥብ ያነሰ ለውጥ አሳይቷል፤ የዋጋ ማስተካከያውንም ያካትታል።",
    outsideTrainingRange: "በዚህ የዋጋ ክልል ውስጥ የስልጠና ስልኮች የሉም፤ ስለዚህ ታሪካዊ የመለያ መጠን አይታይም።",
    whyResult: "ለምን ይህን ውጤት መረጠ?",
    noFactors: "አንድም መረጃ በማሳያው ትክክለኛነት የዋጋ ማስተካከያ ያደረገውን የምክር ዕድል አልቀየረም። ሞዴሉ ሁሉንም መረጃዎች በአንድነት ይመዝናል።",
    forestDecisionWhy: "የገባው ዋጋ ተመሳሳይ ስልኮች ከሚሸጡበት የካታሎግ መለኪያ ሲበልጥ የRandom Forest የሚመከራል ዕድል በመለኪያ ዋጋ/በገባው ዋጋ ይባዛል። ተመሳሳይ ስልኮች ካልተገኙ የተመረጠው ደረጃ የተለመደ ከፍተኛ ዋጋ ይጠቀማል።",
    trainingLabelRate: "የዳታሴት መለያዎች፦ ከ{count} የስልጠና ስልኮች {rate}% ይመከራል ተብለዋል {scope}።",
    exactValueScope: "በዚህ ትክክለኛ እሴት",
    priceBandScope: "በዚህ የዋጋ ክልል",
    raised: "ከፍ",
    lowered: "ዝቅ",
    explanationNote: "እያንዳንዱ ነጥብ አንድን መረጃ ከተለመደው የስልጠና እሴት ጋር ሲያነጻጽር ሌሎቹን የገቡ መረጃዎችና የዋጋ መለኪያውን እንዳሉ ይይዛል። አዎንታዊ ለውጥ የሚመከራል ዕድልን ከፍ ያደርጋል፤ አሉታዊ ለውጥ ያሳንሳል። እነዚህ የሞዴሉን ባህሪ ያሳያሉ እንጂ መንስኤ ወይም የስልክ ጥራት የተረጋገጠ ፍርድ አይደሉም። አጠቃላይ አስፈላጊነት በስልጠና ዳታ ውስጥ ባሉ የዛፍ ውሳኔዎች ላይ ያለውን አስተዋጽኦ እንጂ የዚህ ስልክ ውጤት አቅጣጫ ወይም መጠን አይደለም። የታሪካዊ መለያ መጠኖች የስልጠና ዳታን ብቻ ይገልጻሉ።",
    howItWorks: "ሂደቱ የጎደሉ ቁጥራዊ እሴቶችን በስልጠና ዳታ መካከለኛ እሴቶች ይሞላል፣ ምድቦችን ያስተካክላል፣ የካሜራና ስክሪን መግለጫዎችንም ይተነትናል። የስልክ ሞዴል ስም ለትንበያ አይጠቀምም። 200 ዛፎች ያሉት Random Forest የመጀመሪያ የምድብ ዕድሎችን ያሰላል። የዋጋ መለኪያው ተመሳሳይ መግለጫ ካላቸው እስከ አምስት የካታሎግ ስልኮች መካከለኛ ዋጋ ነው፤ እነዚህ ካልተገኙ የተመረጠው ደረጃ የተለመደ ከፍተኛ ዋጋ ይጠቀማል። ዋጋው ከመለኪያው በላይ ከሆነ የመጀመሪያው የሚመከራል ዕድል በመለኪያ/ዋጋ ይባዛል፤ የማይመከር ዕድሉም ቀሪው ይሆናል። የመጨረሻው ምክር በተስተካከሉ ዕድሎች ላይ ይመሰረታል። የእምነት ውጤቱ ከተስተካከሉ ዕድሎች ከፍተኛው ነው፤ የተረጋገጠ እርግጠኝነት ወይም የስልክ ጥራት መለኪያ አይደለም።",
    optionsError: "ጥቆማዎቹ ለጊዜው አይገኙም። መረጃዎቹን በእጅ ማስገባት ይችላሉ።",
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
  const enteredPrice = form.price_usd === "" ? null : Number(form.price_usd);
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
            {predictionRangeNote && (
              <p className="prediction-hint">{predictionRangeNote}</p>
            )}
            {tierPriceNote && <p className="prediction-hint">{tierPriceNote}</p>}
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
                <p>
                  {text.pricePenalty.replace(
                    "{ratio}",
                    (result.price_penalty_ratio * 100).toFixed(1)
                  )}
                </p>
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
                        {(factor.price_adjustment_included
                          ? factor.impact_percentage_points === 0
                            ? text.priceFactorNoImpact
                            : text.priceFactorImpact
                          : factor.impact_percentage_points === 0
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
                        {factor.training_label_scope === "outside_training_range" && (
                          <span className="prediction-impact-evidence">
                            {" "}{text.outsideTrainingRange}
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
