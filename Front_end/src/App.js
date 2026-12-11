// React state lifecycle helpers, HTTP client, and this application's screen styles.
import React, { useEffect, useState } from "react";
import axios from "axios";
import "./App.css";
import AdminPanel from "./AdminPanel";
import WelcomeScreen from "./WelcomeScreen";
import PredictionPage from "./PredictionPage";

// Allow deployment to point the browser at a backend other than the local default.
const API_URL = process.env.REACT_APP_API_URL || "http://127.0.0.1:8000";
// Keep finder requests to a steady page size; more phones load on demand.
const PAGE_SIZE = 24;

// Keep the finder text in one place so the same screen can switch languages.
const translations = {
  en: {
    eyebrow: "SMARTPHONE FINDER",
    home: "Back to home",
    title: "Find your next phone",
    subtitle: "Search the catalog by phone attributes, compare prices, and explore related phones.",
    budgetMode: "By budget",
    specsMode: "By specifications",
    bothMode: "Budget + specs",
    budgetTitle: "Start with your budget",
    specsTitle: "Choose what matters",
    bothTitle: "Search by any phone attribute",
    budgetHint: "Enter the most you want to spend, or choose the catalog's lowest price.",
    specsHint: "Search specifications only. Price filters are disabled in this mode.",
    bothHint: "Search by any combination of phone attributes. Exact matches rank first; closest matches follow.",
    minPriceButton: "Show lowest-priced phones: USD {min}",
    maxPriceButton: "Show highest-priced phones: USD {max}",
    model: "Model name",
    modelPlaceholder: "e.g. Galaxy, Redmi, iPhone",
    ram: "RAM",
    storage: "Internal storage",
    yes: "Yes",
    no: "No",
    ramPlaceholder: "Any RAM",
    storagePlaceholder: "Any storage",
    processor: "Processor",
    processorPlaceholder: "e.g. Snapdragon, Dimensity",
    operatingSystem: "Operating system",
    osPlaceholder: "Type or choose an OS",
    moreSpecifications: "More specifications",
    batteryCapacity: "Battery (mAh)",
    displaySpec: "Display specification",
    refreshRate: "Refresh rate (Hz)",
    cameraSpec: "Camera specification",
    search: "Find matching phones",
    clear: "Clear filters",
    searchModeLabel: "Search mode",
    languageLabel: "Language",
    results: "Matching phones",
    showing: "Showing {shown} of {total} phones",
    emptyTitle: "No phones match your search",
    emptyText: "Try adjusting your budget or removing one or more filters.",
    loadMore: "Load more ({count} remaining)",
    loading: "Loading phones…",
    loadingSearch: "Finding matching phones…",
    error: "We couldn't load the phone catalog. Check your connection and try again.",
    price: "Price",
    rating: "Rating",
    battery: "Battery",
    display: "Display",
    camera: "Camera",
    details: "Network and features",
    images: "Images",
    videos: "Videos",
    gifs: "GIFs",
    moreDetails: "More phone details",
    notListed: "Not listed",
    fingerprint: "Fingerprint sensor",
    faceUnlock: "Face unlock",
    downloadPdf: "Download results as PDF",
    downloadingPdf: "Preparing your PDF…",
    pdfError: "We couldn't prepare the PDF. Please try again.",
    downloadPhonePdf: "Download phone PDF",
    popularTitle: "Most searched phones",
    popularNote: "AI-recommended phones appear first; search counts are shown below.",
    popularEmpty: "Phones will appear here as people search the catalog.",
    popularSearchCount: "searches",
    popularityError: "Your search results loaded, but phone popularity couldn't be updated.",
    recommendationScoreLabel: "Recommendation: {score}%",
    rateThisPhone: "Rate this phone (0-100)",
    ratingPlaceholder: "e.g. 85",
    submitRating: "Submit rating",
    submittingRating: "Saving rating...",
    averageRating: "Average",
    notRated: "No ratings yet",
    ratingSubmitted: "Thank you! Your rating has been added to the phone's average.",
    ratingError: "We couldn't save your rating. Please try again.",
    recommendationSearching: "Finding recommendations…",
    recommendationBadge: "AI recommendation",
    notRecommendedBadge: "Not recommended",
    preferenceMatch: "Preference match: {score}%",
    recommendationConfidence: "Model confidence: {score}%",
    modelConfidence: "Model confidence",
    anyOption: "Any",
    exactMatch: "Exact Match",
    closestMatch: "Closest match",
    getPhoneRecommendation: "Get AI Recommendation",
    recommendationTitle: "AI recommendation",
    recommendationClose: "Close",
    recommendationLabel: "Recommended",
    notRecommendedLabel: "Not Recommended",
    recommendationDetailsError: "We couldn't load a recommendation for this phone. Please try again.",
  },
  am: {
    eyebrow: "የስልክ መፈለጊያ",
    home: "ወደ መነሻ ተመለስ",
    title: "ቀጣዩን ስልክዎን ያግኙ",
    subtitle: "በስልክ መረጃ ይፈልጉ፣ ዋጋዎችን ያነጻጽሩና ተዛማጅ ስልኮችን ይመልከቱ።",
    budgetMode: "በበጀት",
    specsMode: "በመረጃዎች",
    bothMode: "በበጀትና መረጃ",
    budgetTitle: "በበጀትዎ ይጀምሩ",
    specsTitle: "የሚፈልጉትን ይምረጡ",
    bothTitle: "በበጀትና መረጃዎች በአንድነት ይፈልጉ",
    budgetHint: "ከፍተኛ የሚከፍሉትን ዋጋ ያስገቡ ወይም የዝርዝሩን ዝቅተኛ ዋጋ ይምረጡ።",
    specsHint: "ዋጋ ሳያስገቡ በስልክ መረጃዎች ብቻ ይፈልጉ።",
    bothHint: "በማንኛውም የስልክ መረጃ ይፈልጉ። ትክክለኛ ተዛማጆች በመጀመሪያ ይታያሉ።",
    minPriceButton: "በዝቅተኛ ዋጋ ያሉ ስልኮችን አሳይ፦ USD {min}",
    maxPriceButton: "በከፍተኛ ዋጋ ያሉ ስልኮችን አሳይ፦ USD {max}",
    model: "የሞዴል ስም",
    modelPlaceholder: "ለምሳሌ Galaxy፣ Redmi፣ iPhone",
    ram: "RAM",
    storage: "የውስጥ ማከማቻ",
    yes: "አዎ",
    no: "አይ",
    ramPlaceholder: "ማንኛውም RAM",
    storagePlaceholder: "ማንኛውም ማከማቻ",
    processor: "ፕሮሰሰር",
    processorPlaceholder: "ለምሳሌ Snapdragon፣ Dimensity",
    operatingSystem: "ኦፕሬቲንግ ሲስተም",
    osPlaceholder: "ይጻፉ ወይም ይምረጡ",
    moreSpecifications: "ተጨማሪ መረጃዎች",
    batteryCapacity: "ባትሪ (mAh)",
    displaySpec: "የስክሪን መግለጫ",
    refreshRate: "የማደሻ ፍጥነት (Hz)",
    cameraSpec: "የካሜራ መግለጫ",
    search: "የሚመሳሰሉ ስልኮችን ፈልግ",
    clear: "ማጣሪያዎችን አጽዳ",
    searchModeLabel: "የፍለጋ አይነት",
    languageLabel: "ቋንቋ",
    results: "የተገኙ ስልኮች",
    showing: "ከ{total} ስልኮች {shown} እየታዩ ነው",
    emptyTitle: "ከፍለጋዎ ጋር የሚዛመድ ስልክ አልተገኘም",
    emptyText: "በጀቡን ያስተካክሉ ወይም አንድ ወይም ከዚያ በላይ ማጣሪያዎችን ያስወግዱ።",
    loadMore: "ተጨማሪ አሳይ ({count} ቀርተዋል)",
    loading: "ስልኮች እየተጫኑ ነው…",
    loadingSearch: "የሚዛመዱ ስልኮችን በመፈለግ ላይ…",
    error: "የስልክ ካታሎጉን መጫን አልተቻለም። ግንኙነቱን ያረጋግጡና እንደገና ይሞክሩ።",
    price: "ዋጋ",
    rating: "ደረጃ",
    battery: "ባትሪ",
    display: "ስክሪን",
    camera: "ካሜራ",
    details: "ኔትወርክና ተጨማሪ መረጃ",
    images: "ምስሎች",
    videos: "ቪዲዮዎች",
    gifs: "GIFዎች",
    moreDetails: "ስለ ስልኩ ተጨማሪ መረጃ",
    notListed: "በዳታው ውስጥ የለም",
    fingerprint: "የጣት አሻራ ማንበቢያ",
    faceUnlock: "በፊት መክፈቻ",
    downloadPdf: "ውጤቶቹን በPDF አውርድ",
    downloadingPdf: "PDFዎ እየተዘጋጀ ነው…",
    pdfError: "PDFውን ማዘጋጀት አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
    downloadPhonePdf: "የስልኩን PDF አውርድ",
    popularTitle: "ብዙ ጊዜ የተፈለጉ ስልኮች",
    popularNote: "በAI የሚመከሩት ስልኮች ቀድመው ይታያሉ፤ የፍለጋ ብዛቱም ይታያል።",
    popularEmpty: "ተጠቃሚዎች ካታሎጉን ሲፈልጉ ስልኮች እዚህ ይታያሉ።",
    popularSearchCount: "ፍለጋ",
    popularityError: "የፍለጋ ውጤቶችዎ ተጭነዋል፣ ግን የስልኮችን ታዋቂነት ማዘመን አልተቻለም።",
    recommendationScoreLabel: "የምክር ዕድል፦ {score}%",
    rateThisPhone: "ይህን ስልክ ይመዝኑ (0-100)",
    ratingPlaceholder: "ለምሳሌ 85",
    submitRating: "ደረጃውን ላክ",
    submittingRating: "ደረጃውን በማስቀመጥ ላይ...",
    averageRating: "አማካይ",
    notRated: "እስካሁን ደረጃ አልተሰጠውም",
    ratingSubmitted: "እናመሰግናለን! ደረጃዎ በስልኩ አማካይ ውስጥ ተካትቷል።",
    ratingError: "ደረጃዎን ማስቀመጥ አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
    recommendationSearching: "የሚመከሩ ስልኮችን በመፈለግ ላይ…",
    recommendationBadge: "በAI የተመከረ",
    notRecommendedBadge: "አይመከርም",
    preferenceMatch: "ከፍላጎት ጋር ተዛማጅነት፦ {score}%",
    recommendationConfidence: "የሞዴሉ እምነት፦ {score}%",
    modelConfidence: "የሞዴሉ እምነት",
    anyOption: "ማንኛውም",
    exactMatch: "ትክክለኛ ተዛማጅ",
    closestMatch: "በጣም የቀረበ ተዛማጅ",
    getPhoneRecommendation: "በAI ምክር ያግኙ",
    recommendationTitle: "የAI ምክር",
    recommendationClose: "ዝጋ",
    recommendationLabel: "ይመከራል",
    notRecommendedLabel: "አይመከርም",
    recommendationDetailsError: "ለዚህ ስልክ ምክር ማግኘት አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
  },
};

// A blank value means that the finder should not filter on that field.
const emptyFilters = {
  model: "",
  ram_gb: "",
  storage_gb: "",
  battery_mah: "",
  refresh_rate_hz: "",
  display_spec: "",
  camera_spec: "",
  processor: "",
  operating_system: "",
  specification: "",
  has_fingerprint: "",
  has_face_unlock: "",
};

const getStorageLabel = (phone, notListed) => {
  // Normalize storage display values while preserving the original numeric fallback.
  const storage = phone.storage == null ? "" : String(phone.storage).trim();
  if (storage && !["unknown", "n/a", "na"].includes(storage.toLowerCase())) return storage;
  return phone.storage_gb > 0 ? `${phone.storage_gb} GB` : notListed;
};

function App() {
  // Coordinate catalog search, recommendations, ratings, pagination, and PDF exports.
  // Shared screen state lets the finder and child pages use the same app-level choices.
  const [language, setLanguage] = useState("en");
  const [screen, setScreen] = useState("welcome");
  const [adminToken, setAdminToken] = useState("");
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState(false);
  const [popularityError, setPopularityError] = useState(false);
  const [popularPhones, setPopularPhones] = useState([]);
  const [filters, setFilters] = useState(emptyFilters);
  const [options, setOptions] = useState({
    ram_gb: [],
    storage_gb: [],
    battery_mah: [],
    refresh_rate_hz: [],
    display_specs: [],
    camera_specs: [],
    models: [],
    processors: [],
    operating_systems: [],
    specifications: [],
    has_fingerprint: [],
    has_face_unlock: [],
    cameras: [],
    prices: [],
    min_price: 650,
    max_price: 184999,
    inr_to_usd_rate: 0.010513,
    exchange_rate_date: "2026-10-27",
  });
  const [phones, setPhones] = useState([]);
  const [total, setTotal] = useState(0);
  const [activeSearchParams, setActiveSearchParams] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [recommendationPhone, setRecommendationPhone] = useState(null);
  const [recommendationDetails, setRecommendationDetails] = useState(null);
  const [recommendationDetailsError, setRecommendationDetailsError] = useState(false);
  const [recommendationDetailsLoading, setRecommendationDetailsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [ratingInputs, setRatingInputs] = useState({});
  const [ratingSubmitting, setRatingSubmitting] = useState({});
  const [ratingErrors, setRatingErrors] = useState({});
  const [ratingNotices, setRatingNotices] = useState({});
  const text = translations[language];

  useEffect(() => {
    let active = true;
    // Hydrate the finder from one consistent set of catalog endpoints.
    Promise.all([
      axios.get(`${API_URL}/phones/options`),
      axios.get(`${API_URL}/phones`, { params: { limit: PAGE_SIZE, offset: 0 } }),
      axios.get(`${API_URL}/phones/popular`),
    ])
      .then(([optionsResponse, phonesResponse, popularResponse]) => {
        if (!active) return;
        setOptions(optionsResponse.data);
        setPhones(phonesResponse.data.items);
        setTotal(phonesResponse.data.total);
        setPopularPhones(popularResponse.data.items);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateFilter = (event) => {
    setFilters({ ...filters, [event.target.name]: event.target.value });
  };

  // Reload shared catalog data after an admin changes the catalog.
  const refreshPhoneOptions = async () => {
    const [optionsResponse, phonesResponse, popularResponse] = await Promise.all([
      axios.get(`${API_URL}/phones/options`),
      axios.get(`${API_URL}/phones`, { params: { limit: PAGE_SIZE, offset: 0 } }),
      axios.get(`${API_URL}/phones/popular`),
    ]);
    setOptions(optionsResponse.data);
    setPhones(phonesResponse.data.items);
    setTotal(phonesResponse.data.total);
    setPopularPhones(popularResponse.data.items);
  };

  // Add paging values and omit blank filters before sending a request.
  const requestParams = (values, offset = 0) => {
    const params = { limit: PAGE_SIZE, offset };
    Object.entries(values).forEach(([key, value]) => {
      if (value !== "") params[key] = value;
    });
    return params;
  };

  const searchFilterValues = (values) => Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== "")
  );

  // Sorting changes display order, so do not send it as a phone preference.
  const recommendationPreferences = () => {
    const preferences = { ...activeSearchParams };
    delete preferences.sort;
    return preferences;
  };

  const searchPhones = async (event, values = filters, sort = "model") => {
    if (event) event.preventDefault();
    const params = searchFilterValues(values);
    if (sort !== "model") params.sort = sort;
    setActiveSearchParams(params);
    setLoading(true);
    setError(false);
    setHasSearched(true);
    try {
      const response = await axios.get(`${API_URL}/phones`, {
        params: requestParams(params),
      });
      setPhones(response.data.items);
      setTotal(response.data.total);
      setPopularityError(false);
      // Popularity is a separate aggregate update; don't discard successful results if it fails.
      const interestParams = Object.fromEntries(
        Object.entries(params).filter(([key]) => key !== "sort")
      );
      if (Object.keys(interestParams).length > 0) {
        try {
          await axios.post(`${API_URL}/phones/search-interest`, interestParams);
          const popularResponse = await axios.get(`${API_URL}/phones/popular`);
          setPopularPhones(popularResponse.data.items);
        } catch {
          setPopularityError(true);
        }
      }
    } catch {
      setError(true);
      setPhones([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  };

  // Reset both the visible inputs and the results to the unfiltered catalog.
  const clearFilters = () => {
    setFilters({ ...emptyFilters });
    searchPhones(null, emptyFilters);
  };

  const searchPopularPhone = (phone) => {
    const nextFilters = { ...emptyFilters, model: phone.model };
    setFilters(nextFilters);
    searchPhones(null, nextFilters);
  };

  const searchLowestPricePhones = () => {
    const nextFilters = { ...emptyFilters };
    setFilters(nextFilters);
    searchPhones(null, nextFilters, "price_asc");
  };

  const searchHighestPricePhones = () => {
    const nextFilters = { ...emptyFilters };
    setFilters(nextFilters);
    searchPhones(null, nextFilters, "price_desc");
  };

  // Ask the backend for a recommendation using the current search preferences.
  const getPhoneRecommendation = async (phone) => {
    setRecommendationPhone(phone);
    setRecommendationDetails(null);
    setRecommendationDetailsError(false);
    setRecommendationDetailsLoading(true);
    try {
      const response = await axios.post(
        `${API_URL}/phones/${phone.phone_id}/recommendation`,
        recommendationPreferences()
      );
      setRecommendationDetails(response.data);
    } catch {
      setRecommendationDetailsError(true);
    } finally {
      setRecommendationDetailsLoading(false);
    }
  };

  const closeRecommendation = () => {
    setRecommendationPhone(null);
    setRecommendationDetails(null);
    setRecommendationDetailsError(false);
  };

  // Save a rating, then update only that phone's displayed average.
  const submitPhoneRating = async (event, phone) => {
    event.preventDefault();
    const phoneId = phone.phone_id;
    const rating = Number(ratingInputs[phoneId]);
    setRatingSubmitting((current) => ({ ...current, [phoneId]: true }));
    setRatingErrors((current) => ({ ...current, [phoneId]: false }));
    setRatingNotices((current) => ({ ...current, [phoneId]: false }));
    try {
      const response = await axios.post(`${API_URL}/phones/${phoneId}/rating`, { rating });
      setPhones((currentPhones) => currentPhones.map((currentPhone) => (
        currentPhone.phone_id === phoneId
          ? { ...currentPhone, rating: response.data.rating }
          : currentPhone
      )));
      setRatingNotices((current) => ({ ...current, [phoneId]: true }));
      setRatingInputs((current) => ({ ...current, [phoneId]: "" }));
    } catch (requestError) {
      setRatingErrors((current) => ({ ...current, [phoneId]: true }));
    } finally {
      setRatingSubmitting((current) => ({ ...current, [phoneId]: false }));
    }
  };

  // Request the next page using the current search and append it to the list.
  const loadMore = async () => {
    setLoadingMore(true);
    setError(false);
    try {
      const response = await axios.get(`${API_URL}/phones`, {
        params: requestParams(activeSearchParams, phones.length),
      });
      setPhones((currentPhones) => [...currentPhones, ...response.data.items]);
      setTotal(response.data.total);
    } catch (requestError) {
      setError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  const downloadPdf = async (phone = null) => {
    setExportingPdf(true);
    setPdfError(false);
    try {
      const response = await axios.get(
        phone ? `${API_URL}/phones/${phone.phone_id}/pdf` : `${API_URL}/phones/export/pdf`,
        {
        params: phone ? undefined : activeSearchParams,
        responseType: "blob",
        }
      );
      const url = window.URL.createObjectURL(response.data);
      // Trigger a browser download without retaining the temporary object URL.
      const link = document.createElement("a");
      link.href = url;
      link.download = phone
        ? `${phone.model.replace(/[^A-Za-z0-9._-]+/g, "-")}.pdf`
        : "mela-smartphone-catalog.pdf";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (requestError) {
      setPdfError(true);
    } finally {
      setExportingPdf(false);
    }
  };

  const field = (name, label, content, className = "") => (
    <div className={`filter-field ${className}`}>
      <label htmlFor={name}>{label}</label>
      {content}
    </div>
  );

  const shownText = text.showing
    .replace("{shown}", phones.length.toLocaleString())
    .replace("{total}", total.toLocaleString());
  const hasSearchCriteria = Object.keys(activeSearchParams).some((key) => key !== "sort");
  const hasExactMatch = phones.some((phone) => phone.exact_match);

  if (screen === "welcome") {
    return (
      <WelcomeScreen
        language={language}
        onContinue={() => setScreen("finder")}
        onPredict={() => setScreen("prediction")}
        onAdmin={() => setScreen("admin")}
        onLanguageChange={setLanguage}
      />
    );
  }

  if (screen === "prediction") {
    return (
      <PredictionPage
        language={language}
        onBack={() => setScreen("welcome")}
      />
    );
  }

  if (screen === "admin") {
    return (
      <AdminPanel
        adminToken={adminToken}
        language={language}
        onAuthenticated={setAdminToken}
        onBack={() => setScreen("finder")}
        onCatalogChange={refreshPhoneOptions}
        onLanguageChange={setLanguage}
        options={options}
      />
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="wordmark" href="#top" aria-label="Mela home">
          <span className="wordmark-mark">M</span>
          <span>MELA</span>
        </a>
        <div className="topbar-meta">
          <button type="button" className="admin-open" onClick={() => setScreen("welcome")}>{text.home}</button>
          <button type="button" className="admin-open" onClick={() => setScreen("admin")}>Admin</button>
          <div className="language-switch" aria-label={text.languageLabel}>
            <button
              type="button"
              className={language === "en" ? "active" : ""}
              aria-pressed={language === "en"}
              onClick={() => setLanguage("en")}
            >
              EN
            </button>
            <button
              type="button"
              className={language === "am" ? "active" : ""}
              aria-pressed={language === "am"}
              onClick={() => setLanguage("am")}
            >
              አማ
            </button>
          </div>
        </div>
      </header>

      <main id="top" className={`main-content ${language === "am" ? "amharic" : ""}`}>
        <section className="intro">
          <p className="eyebrow">{text.eyebrow}</p>
          <h1>{text.title}</h1>
          <p className="intro-copy">{text.subtitle}</p>
        </section>

        <section className="finder-layout" aria-label={text.eyebrow}>
          <aside className="filter-panel">
            <div className="filter-heading">
              <h2>{text.bothTitle}</h2>
              <p>{text.bothHint}</p>
            </div>

            <form className="filters-form" onSubmit={searchPhones}>
              <div className="filter-grid">
                {field("model", text.model, <input id="model" name="model" type="search" list="model-options" value={filters.model} onChange={updateFilter} placeholder={text.modelPlaceholder} />, "model-field")}
                {field("ram_gb", text.ram, <input id="ram_gb" name="ram_gb" type="number" min="1" list="ram-options" value={filters.ram_gb} onChange={updateFilter} placeholder={text.ramPlaceholder} />, "ram-field")}
                {field("storage_gb", text.storage, <input id="storage_gb" name="storage_gb" type="number" min="1" list="storage-options" value={filters.storage_gb} onChange={updateFilter} placeholder={text.storagePlaceholder} />, "storage-field")}
                {field("processor", text.processor, <input id="processor" name="processor" type="search" list="processor-options" value={filters.processor} onChange={updateFilter} placeholder={text.processorPlaceholder} />, "processor-field")}
                {field("operating_system", text.operatingSystem, <input id="operating_system" name="operating_system" type="search" list="os-options" value={filters.operating_system} onChange={updateFilter} placeholder={text.osPlaceholder} />, "os-field")}
                <details className="advanced-specs">
                  <summary>{text.moreSpecifications}</summary>
                  <div className="advanced-specs-grid">
                    {field("battery_mah", text.batteryCapacity, <input id="battery_mah" name="battery_mah" type="number" min="1" list="battery-options" value={filters.battery_mah} onChange={updateFilter} />)}
                    {field("refresh_rate_hz", text.refreshRate, <input id="refresh_rate_hz" name="refresh_rate_hz" type="number" min="1" list="refresh-options" value={filters.refresh_rate_hz} onChange={updateFilter} />)}
                    {field("display_spec", text.displaySpec, <input id="display_spec" name="display_spec" type="search" list="display-spec-options" value={filters.display_spec} onChange={updateFilter} />)}
                    {field("camera_spec", text.cameraSpec, <input id="camera_spec" name="camera_spec" type="search" list="camera-spec-options" value={filters.camera_spec} onChange={updateFilter} />)}
                    {field("specification", text.details, <input id="specification" name="specification" type="search" list="specification-options" value={filters.specification} onChange={updateFilter} />)}
                    {field("has_fingerprint", text.fingerprint, (
                      <select id="has_fingerprint" name="has_fingerprint" value={filters.has_fingerprint} onChange={updateFilter}>
                        <option value="">{text.anyOption}</option>
                        {options.has_fingerprint.map((value) => <option key={value} value={value}>{value === "Yes" ? text.yes : value === "No" ? text.no : text.notListed}</option>)}
                      </select>
                    ))}
                    {field("has_face_unlock", text.faceUnlock, (
                      <select id="has_face_unlock" name="has_face_unlock" value={filters.has_face_unlock} onChange={updateFilter}>
                        <option value="">{text.anyOption}</option>
                        {options.has_face_unlock.map((value) => <option key={value} value={value}>{value === "Yes" ? text.yes : value === "No" ? text.no : text.notListed}</option>)}
                      </select>
                    ))}
                  </div>
                </details>
              </div>
              <div className="price-range-note">
                <button className="min-price-button" type="button" onClick={searchLowestPricePhones}>
                  {text.minPriceButton.replace("{min}", Number(options.min_price).toLocaleString("en-US", { maximumFractionDigits: 2 }))}
                </button>
                <button className="min-price-button" type="button" onClick={searchHighestPricePhones}>
                  {text.maxPriceButton.replace("{max}", Number(options.max_price).toLocaleString("en-US", { maximumFractionDigits: 2 }))}
                </button>
              </div>
              <datalist id="model-options">{options.models.map((value) => <option key={value} value={value} />)}</datalist>
              <datalist id="ram-options">{options.ram_gb.map((value) => <option key={value} value={value} />)}</datalist>
              <datalist id="storage-options">{options.storage_gb.map((value) => <option key={value} value={value} />)}</datalist>
              <datalist id="processor-options">{options.processors.map((value) => <option key={value} value={value} />)}</datalist>
              <datalist id="os-options">{options.operating_systems.map((value) => <option key={value} value={value} />)}</datalist>
              <datalist id="battery-options">{options.battery_mah.map((value) => <option key={value} value={value} />)}</datalist>
              <datalist id="refresh-options">{options.refresh_rate_hz.map((value) => <option key={value} value={value} />)}</datalist>
              <datalist id="display-spec-options">{options.display_specs.map((value) => <option key={value} value={value} />)}</datalist>
              <datalist id="camera-spec-options">{options.camera_specs.map((value) => <option key={value} value={value} />)}</datalist>
              <datalist id="specification-options">{options.specifications.map((value) => <option key={value} value={value} />)}</datalist>
              <div className="filter-actions">
                <button className="search-button" type="submit" disabled={loading}>
                  {loading && hasSearched ? text.loadingSearch : text.search}
                </button>
                <button className="clear-button" type="button" onClick={clearFilters}>
                  {text.clear}
                </button>
              </div>
            </form>
          </aside>

          <section className="results-panel" aria-live="polite">
            <div className="results-heading">
              <div>
                <p className="eyebrow">{text.results}</p>
                <h2>{shownText}</h2>
              </div>
              <div className="results-actions">
                <button className="pdf-button" type="button" onClick={() => downloadPdf()} disabled={exportingPdf}>
                  {exportingPdf ? text.downloadingPdf : text.downloadPdf}
                </button>
                <span className="results-count">{total.toLocaleString()}</span>
              </div>
            </div>

            {error && <p className="error-message" role="alert">{text.error}</p>}
            {pdfError && <p className="error-message" role="alert">{text.pdfError}</p>}
            {popularityError && <p className="error-message" role="alert">{text.popularityError}</p>}
            <section className="popular-panel" aria-labelledby="popular-heading">
              <div className="popular-heading">
                <h3 id="popular-heading">{text.popularTitle}</h3>
                <p>{text.popularNote}</p>
              </div>
              {popularPhones.length ? (
                <div className="popular-list">
                  {popularPhones.map((phone) => (
                    <button
                      className="popular-phone"
                      key={phone.phone_id}
                      type="button"
                      onClick={() => searchPopularPhone(phone)}
                    >
                      <span>
                        <strong>{phone.model}</strong>
                        <small>
                          {text.recommendationScoreLabel.replace(
                            "{score}",
                            phone.recommendation_score.toLocaleString()
                          )}
                          {" · "}
                          {phone.search_count.toLocaleString()} {text.popularSearchCount}
                        </small>
                      </span>
                      <b>
                        {new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })
                          .format(phone.price_usd)}
                      </b>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="popular-empty">{text.popularEmpty}</p>
              )}
            </section>
            {loading ? (
              <div className="empty-state"><p>{text.loading}</p></div>
            ) : phones.length === 0 ? (
              <div className="empty-state">
                <span className="empty-mark">0</span>
                <h3>{text.emptyTitle}</h3>
                <p>{text.emptyText}</p>
              </div>
            ) : (
              <>
                <div className="phone-grid">
                  {phones.map((phone) => (
                    <article className="phone-card" key={phone.phone_id}>
                      <div className="phone-card-top">
                        <div className="phone-title">
                          <span className="phone-kicker">{phone.operating_system || text.catalog}</span>
                          <h3>{phone.model}</h3>
                          {phone.exact_match ? (
                            <span className="exact-match-badge">{text.exactMatch}</span>
                          ) : hasSearchCriteria && !hasExactMatch ? (
                            <span className="closest-match-badge">{text.closestMatch}</span>
                          ) : null}
                          {phone.match_score != null && hasSearchCriteria && (
                            <span className="phone-match-score">
                              {text.preferenceMatch.replace("{score}", phone.match_score.toLocaleString())}
                            </span>
                          )}
                          <div className="media-links" aria-label={`${phone.model} media links`}>
                            <a className="media-link image-link" href={phone.image_search_url} target="_blank" rel="noreferrer">{text.images}</a>
                            <a className="media-link video-link" href={phone.video_search_url} target="_blank" rel="noreferrer">{text.videos}</a>
                            <a className="media-link gif-link" href={phone.gif_search_url} target="_blank" rel="noreferrer">{text.gifs}</a>
                          </div>
                        </div>
                        <div className="phone-price">
                          <span>{text.price}</span>
                          <strong>
                            {new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })
                              .format(phone.price_usd)}
                          </strong>
                        </div>
                      </div>
                      <div className="rating-line">
                        <span className="rating-star">★</span> {text.rating}{" "}
                        {phone.rating == null ? text.notRated : `${Number(phone.rating).toFixed(1)}/100`}
                      </div>
                      <form className="phone-rating-form" onSubmit={(event) => submitPhoneRating(event, phone)}>
                        <label htmlFor={`phone-rating-${phone.phone_id}`}>{text.rateThisPhone}</label>
                        <div className="phone-rating-controls">
                          <input
                            id={`phone-rating-${phone.phone_id}`}
                            type="number"
                            min="0"
                            max="100"
                            step="1"
                            required
                            value={ratingInputs[phone.phone_id] ?? ""}
                            onChange={(event) => setRatingInputs((current) => ({
                              ...current,
                              [phone.phone_id]: event.target.value,
                            }))}
                            placeholder={text.ratingPlaceholder}
                          />
                          <span className="phone-rating-average">
                            {text.averageRating}:{" "}
                            {phone.rating == null ? text.notRated : `${Number(phone.rating).toFixed(1)}/100`}
                          </span>
                          <button
                            className="phone-rating-submit"
                            type="submit"
                            disabled={ratingSubmitting[phone.phone_id]}
                          >
                            {ratingSubmitting[phone.phone_id] ? text.submittingRating : text.submitRating}
                          </button>
                        </div>
                        {ratingErrors[phone.phone_id] && (
                          <p className="error-message" role="alert">{text.ratingError}</p>
                        )}
                        {ratingNotices[phone.phone_id] && (
                          <p className="admin-notice" role="status">{text.ratingSubmitted}</p>
                        )}
                      </form>
                      <div className="phone-specs">
                        <div><span>{text.ram}</span><strong>{phone.ram_gb ? `${phone.ram_gb} GB` : phone.ram || "—"}</strong></div>
                        <div><span>{text.storage}</span><strong>{getStorageLabel(phone, text.notListed)}</strong></div>
                        <div><span>{text.processor}</span><strong>{phone.processor || "—"}</strong></div>
                        <div><span>{text.battery}</span><strong>{phone.battery_mah ? `${phone.battery_mah} mAh` : "—"}</strong></div>
                        <div><span>{text.display}</span><strong>{phone.display_spec || "—"}</strong></div>
                        <div><span>{text.camera}</span><strong>{phone.camera_spec || "—"}</strong></div>
                      </div>
                      {phone.recommended !== undefined && (
                        <div className={`recommendation-badge ${phone.recommended ? "is-recommended" : "is-not-recommended"}`}>
                          <strong>{phone.recommended ? text.recommendationBadge : text.notRecommendedBadge}</strong>
                          <span>{text.recommendationConfidence.replace(
                            "{score}",
                            phone.confidence.toLocaleString()
                          )}</span>
                        </div>
                      )}
                      <button
                        className="phone-recommendation-button"
                        type="button"
                        onClick={() => getPhoneRecommendation(phone)}
                      >
                        {text.getPhoneRecommendation}
                      </button>
                      <button
                        className="phone-pdf-button"
                        type="button"
                        onClick={() => downloadPdf(phone)}
                        disabled={exportingPdf}
                      >
                        {exportingPdf ? text.downloadingPdf : text.downloadPhonePdf}
                      </button>
                      <details className="phone-more">
                        <summary>{text.moreDetails}</summary>
                        <dl>
                          <div><dt>{text.operatingSystem}</dt><dd>{phone.operating_system || text.notListed}</dd></div>
                          <div><dt>{text.storage}</dt><dd>{getStorageLabel(phone, text.notListed)}</dd></div>
                          <div><dt>{text.ram}</dt><dd>{phone.ram_gb ? `${phone.ram_gb} GB` : phone.ram || text.notListed}</dd></div>
                          <div><dt>{text.batteryCapacity}</dt><dd>{phone.battery_mah ? `${phone.battery_mah} mAh` : text.notListed}</dd></div>
                          <div><dt>{text.displaySpec}</dt><dd>{phone.display_spec || text.notListed}</dd></div>
                          <div><dt>{text.refreshRate}</dt><dd>{phone.refresh_rate_hz ? `${phone.refresh_rate_hz} Hz` : text.notListed}</dd></div>
                          <div><dt>{text.cameraSpec}</dt><dd>{phone.camera_spec || text.notListed}</dd></div>
                          <div><dt>{text.details}</dt><dd>{phone.specification || text.notListed}</dd></div>
                          <div><dt>{text.fingerprint}</dt><dd>{phone.has_fingerprint || text.notListed}</dd></div>
                          <div><dt>{text.faceUnlock}</dt><dd>{phone.has_face_unlock || text.notListed}</dd></div>
                        </dl>
                      </details>
                    </article>
                  ))}
                </div>
                {phones.length < total && (
                  <button className="load-more" type="button" onClick={loadMore} disabled={loadingMore}>
                    {loadingMore
                      ? text.loadingSearch
                      : text.loadMore.replace("{count}", (total - phones.length).toLocaleString())}
                  </button>
                )}
              </>
            )}
          </section>
        </section>
      </main>
      {recommendationPhone && (
        <div className="recommendation-modal-backdrop">
          <section
            className="recommendation-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="recommendation-modal-title"
          >
            <header className="recommendation-modal-header">
              <div>
                <p className="eyebrow">{text.recommendationTitle}</p>
                <h2 id="recommendation-modal-title">{recommendationPhone.model}</h2>
              </div>
              <button type="button" onClick={closeRecommendation}>
                {text.recommendationClose}
              </button>
            </header>
            {recommendationDetailsLoading ? (
              <p>{text.recommendationSearching}</p>
            ) : recommendationDetailsError ? (
              <p className="error-message" role="alert">{text.recommendationDetailsError}</p>
            ) : recommendationDetails && (
              <div className="recommendation-modal-content">
                <span className={`recommendation-verdict ${recommendationDetails.recommended ? "is-recommended" : "is-not-recommended"}`}>
                  {recommendationDetails.recommended ? text.recommendationLabel : text.notRecommendedLabel}
                </span>
                <dl>
                  <div>
                    <dt>{text.modelConfidence}</dt>
                    <dd>{recommendationDetails.confidence}%</dd>
                  </div>
                </dl>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default App;