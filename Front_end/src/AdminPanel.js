// React state hooks and the HTTP client used for catalog administration.
import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";

// Use the configured backend URL, with localhost for development.
const API_URL = process.env.REACT_APP_API_URL || "http://127.0.0.1:8000";
// Defaults used when the admin starts a new catalog record.
const emptyPhone = {
  model: "",
  brand: "",
  series_tier: "Budget",
  price_usd: "",
  processor: "",
  operating_system: "",
  specification: "",
  ram_gb: "",
  storage_gb: "",
  battery_mah: "",
  display_spec: "",
  refresh_rate_hz: "",
  camera_spec: "",
  has_fingerprint: "Not listed",
  has_face_unlock: "Not listed",
  image_search_url: "",
  video_search_url: "",
  gif_search_url: "",
};

// Each tuple maps a catalog field to its label, input type, and required status.
const fields = [
  ["model", "model", "text", true],
  ["brand", "brand", "text", true],
  ["series_tier", "seriesTier", "select", true],
  ["price_usd", "price", "number", true],
  ["processor", "processor", "text", true],
  ["operating_system", "operatingSystem", "text", false],
  ["specification", "specification", "text", false],
  ["ram_gb", "ram", "number", true],
  ["storage_gb", "storage", "number", true],
  ["battery_mah", "battery", "number", true],
  ["display_spec", "displaySpec", "text", true],
  ["refresh_rate_hz", "refreshRate", "number", true],
  ["camera_spec", "cameraDetails", "text", true],
  ["image_search_url", "imageUrl", "text", false],
  ["video_search_url", "videoUrl", "text", false],
  ["gif_search_url", "gifUrl", "text", false],
];

// Link each editor field to its matching suggestion list from the API.
const datasetOptionsByField = {
  model: "models",
  brand: "brands",
  price_usd: "prices",
  processor: "processors",
  operating_system: "operating_systems",
  specification: "specifications",
  ram_gb: "ram_gb",
  storage_gb: "storage_gb",
  battery_mah: "battery_mah",
  display_spec: "display_specs",
  refresh_rate_hz: "refresh_rate_hz",
  camera_spec: "camera_specs",
};

const seriesTierExamples = {
  Budget: "Galaxy M/F, Tecno Spark, Redmi A/C",
  "Mid-Range": "Galaxy A, OnePlus Nord, Redmi Note",
  Flagship: "Galaxy S/Ultra, iPhone Pro Max, Xiaomi Ultra",
};

// Keep sign-in, signup, and catalog-editor messages in both supported languages.
const adminTranslations = {
  en: {
    language: "Language",
    finder: "Phone finder",
    signOut: "Sign out admin",
    checking: "Checking admin account...",
    eyebrow: "ADMIN ACCESS",
    catalogEyebrow: "ADMIN CATALOG",
    createAccount: "Create the admin account",
    signInTitle: "Sign in to manage the catalog",
    signupHint: "Create the admin account. Use a password with at least 8 characters.",
    signinHint: "Sign in with the admin email and password.",
    fullName: "Full name",
    email: "Email",
    password: "Password",
    confirmPassword: "Confirm password",
    passwordMismatch: "Passwords do not match.",
    signup: "Sign up",
    signin: "Sign in",
    wait: "Please wait...",
    alreadyAccount: "Already created the admin account?",
    needAccount: "Need to create the admin account?",
    manage: "Manage smartphones",
    addPhone: "Add phone",
    findPhone: "Find a phone",
    searchModel: "Search by model",
    selectPhone: "Select a phone to edit...",
    catalogEntries: "catalog entries",
    editPhone: "Edit phone",
    newPhone: "Add a new phone",
    model: "Model",
    brand: "Brand",
    seriesTier: "Series tier",
    price: "Price (USD)",
    processor: "Processor",
    operatingSystem: "Operating system",
    ram: "RAM (GB)",
    storage: "Storage (GB)",
    battery: "Battery (mAh)",
    displaySpec: "Display specification",
    refreshRate: "Refresh rate (Hz)",
    specification: "Network and features",
    cameraDetails: "Camera description",
    hasFingerprint: "Fingerprint sensor",
    hasFaceUnlock: "Face unlock",
    notListed: "Not listed",
    imageUrl: "Image search URL",
    videoUrl: "Video search URL",
    gifUrl: "GIF search URL",
    yes: "Yes",
    no: "No",
    saving: "Saving...",
    save: "Save changes",
    addToDataset: "Create phone",
    clearForm: "Clear form",
    delete: "Delete phone",
    confirmDelete: "Delete this phone?",
    added: "Phone added to the catalog.",
    updated: "Phone details updated.",
    deleted: "Phone removed from the catalog.",
    accountCreated: "Your admin account is ready. Sign in to manage the catalog.",
    requestFailed: "We couldn't complete the admin request. Check your connection and try again.",
    catalogRefreshFailed: "The catalog was updated, but the phone finder couldn't refresh its price range.",
    invalidCredentials: "Invalid email or password.",
    accountExists: "An admin account has already been created.",
    invalidForm: "Some information is missing or invalid. Review the form and try again.",
    serviceUnavailable: "The admin service is temporarily unavailable. Please try again later.",
  },
  am: {
    language: "ቋንቋ",
    finder: "ወደ ስልክ ፈላጊ",
    signOut: "ከአስተዳዳሪ ውጣ",
    checking: "የአስተዳዳሪ መለያን በማረጋገጥ ላይ...",
    eyebrow: "የአስተዳዳሪ መግቢያ",
    catalogEyebrow: "የአስተዳዳሪ ዳታ",
    createAccount: "የአስተዳዳሪ መለያ ይፍጠሩ",
    signInTitle: "ዳታውን ለማስተዳደር ይግቡ",
    signupHint: "የአስተዳዳሪ መለያ ይፍጠሩ። ቢያንስ 8 ፊደላት ያሉት የይለፍ ቃል ይጠቀሙ።",
    signinHint: "በአስተዳዳሪ ኢሜይልና የይለፍ ቃል ይግቡ።",
    fullName: "ሙሉ ስም",
    email: "ኢሜይል",
    password: "የይለፍ ቃል",
    confirmPassword: "የይለፍ ቃሉን ያረጋግጡ",
    passwordMismatch: "የይለፍ ቃሎቹ አይዛመዱም።",
    signup: "መለያ ይፍጠሩ",
    signin: "ይግቡ",
    wait: "በመጠበቅ ላይ...",
    alreadyAccount: "የአስተዳዳሪ መለያ አለዎት?",
    needAccount: "የአስተዳዳሪ መለያ ይፈጥሩ?",
    manage: "ስልኮችን ያስተዳድሩ",
    addPhone: "ስልክ ጨምር",
    findPhone: "ስልክ ፈልግ",
    searchModel: "በሞዴል ፈልግ",
    selectPhone: "ለማስተካከል ስልክ ይምረጡ...",
    catalogEntries: "ስልኮች",
    editPhone: "ስልክ አስተካክል",
    newPhone: "አዲስ ስልክ ጨምር",
    model: "ሞዴል",
    brand: "ብራንድ",
    seriesTier: "የምርት ደረጃ",
    price: "ዋጋ (USD)",
    processor: "ፕሮሰሰር",
    operatingSystem: "ኦፕሬቲንግ ሲስተም",
    ram: "RAM (GB)",
    storage: "ማከማቻ (GB)",
    battery: "ባትሪ (mAh)",
    displaySpec: "የስክሪን መግለጫ",
    refreshRate: "የስክሪን ፍጥነት (Hz)",
    specification: "ኔትወርክና ተጨማሪ መረጃ",
    cameraDetails: "የካሜራ መግለጫ",
    hasFingerprint: "የጣት አሻራ ማንበቢያ",
    hasFaceUnlock: "በፊት መክፈቻ",
    notListed: "በዳታው ውስጥ የለም",
    imageUrl: "የምስል ፍለጋ URL",
    videoUrl: "የቪዲዮ ፍለጋ URL",
    gifUrl: "የGIF ፍለጋ URL",
    yes: "አዎ",
    no: "አይ",
    saving: "በማስቀመጥ ላይ...",
    save: "ለውጦችን አስቀምጥ",
    addToDataset: "ስልክ ፍጠር",
    clearForm: "ቅጹን አጽዳ",
    delete: "ስልኩን ሰርዝ",
    confirmDelete: "ይህን ስልክ ይሰርዙ?",
    added: "ስልኩ ወደ ካታሎጉ ታክሏል።",
    updated: "የስልኩ ዝርዝሮች ተስተካክለዋል።",
    deleted: "ስልኩ ከካታሎጉ ተወግዷል።",
    accountCreated: "የአስተዳዳሪ መለያዎ ዝግጁ ነው። ካታሎጉን ለማስተዳደር ይግቡ።",
    requestFailed: "የአስተዳዳሪ ጥያቄውን ማጠናቀቅ አልተቻለም። ግንኙነቱን ያረጋግጡና እንደገና ይሞክሩ።",
    catalogRefreshFailed: "ካታሎጉ ተዘምኗል፣ ግን የስልክ ፈላጊውን የዋጋ ክልል ማደስ አልተቻለም።",
    invalidCredentials: "ኢሜይሉ ወይም የይለፍ ቃሉ ትክክል አይደሉም።",
    accountExists: "የአስተዳዳሪ መለያ አስቀድሞ ተፈጥሯል።",
    invalidForm: "አንዳንድ መረጃዎች የጎደሉ ወይም የተሳሳቱ ናቸው። ቅጹን አረጋግጠው እንደገና ይሞክሩ።",
    serviceUnavailable: "የአስተዳዳሪ አገልግሎቱ ለጊዜው አይገኝም። ቆይተው እንደገና ይሞክሩ።",
  },
};

const getErrorMessage = (error, language) =>
  // Extract the API error detail or provide a language-specific fallback.
  ({
    401: adminTranslations[language].invalidCredentials,
    409: adminTranslations[language].accountExists,
    422: adminTranslations[language].invalidForm,
    503: adminTranslations[language].serviceUnavailable,
  }[error.response?.status] || error.response?.data?.detail || adminTranslations[language].requestFailed);

function AdminPanel({
  adminToken,
  onAuthenticated,
  onBack,
  language,
  onLanguageChange,
  onCatalogChange,
  options = {},
}) {
  const text = adminTranslations[language];
  // Use backend-provided yes/no values for the two sensor fields.
  const sensorChoices = [
    ["has_fingerprint", text.hasFingerprint, options.has_fingerprint || []],
    ["has_face_unlock", text.hasFaceUnlock, options.has_face_unlock || []],
  ];
  const [accountConfigured, setAccountConfigured] = useState(null);
  const [authMode, setAuthMode] = useState("loading");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [phones, setPhones] = useState([]);
  const [selectedPhoneId, setSelectedPhoneId] = useState("");
  const [filter, setFilter] = useState("");
  const [form, setForm] = useState(emptyPhone);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    // The backend decides whether the first visit should create or sign into the single admin.
    axios.get(`${API_URL}/admin/status`)
      .then((response) => {
        if (!active) return;
        const configured = response.data.configured;
        setAccountConfigured(configured);
        setAuthMode(configured ? "signin" : "signup");
      })
      .catch((requestError) => {
        if (!active) return;
        setAccountConfigured(true);
        setAuthMode("signin");
        setError(getErrorMessage(requestError, language));
      });
    return () => {
      active = false;
    };
  }, [language]);

  useEffect(() => {
    if (!adminToken) return undefined;
    let active = true;
    // Admin catalog requests include the in-memory session token.
    axios.get(`${API_URL}/admin/phones`, {
      headers: { "X-Admin-Token": adminToken },
    })
      .then((response) => {
        if (active) setPhones(response.data.items);
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError, language));
      });
    return () => {
      active = false;
    };
  }, [adminToken, language]);

  // Search model names by tokens and small spelling differences, then sort them.
  const sortedPhones = useMemo(() => {
    const query = filter.trim().toLowerCase();
    const queryTokens = query.split(/[^a-z0-9]+/).filter(Boolean);
    const filteredPhones = query
      ? phones.filter((phone) => {
        const modelTokens = phone.model.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
        return queryTokens.every((queryToken) => modelTokens.some((modelToken) => {
          if (modelToken.includes(queryToken) || queryToken.includes(modelToken)) return true;
          if (queryToken.length < 3) return false;
          const previous = Array.from({ length: modelToken.length + 1 }, (_, index) => index);
          for (let row = 1; row <= queryToken.length; row += 1) {
            const current = [row];
            for (let column = 1; column <= modelToken.length; column += 1) {
              current[column] = Math.min(
                current[column - 1] + 1,
                previous[column] + 1,
                previous[column - 1] + (queryToken[row - 1] === modelToken[column - 1] ? 0 : 1)
              );
            }
            previous.splice(0, previous.length, ...current);
          }
          return 1 - previous[modelToken.length] / Math.max(queryToken.length, modelToken.length) >= 0.72;
        }));
      })
      : phones;
    return [...filteredPhones].sort((first, second) =>
      first.model.localeCompare(second.model, undefined, { sensitivity: "base" })
    );
  }, [filter, phones]);

  const beginNewPhone = () => {
    setSelectedPhoneId("");
    setFilter("");
    setForm({ ...emptyPhone });
    setError("");
    setNotice("");
  };

  // Load a selected catalog record into the editable form.
  const selectPhone = async (event) => {
    const phoneId = event.target.value;
    setSelectedPhoneId(phoneId);
    setNotice("");
    setError("");
    if (!phoneId) {
      setForm({ ...emptyPhone });
      return;
    }

    setBusy(true);
    try {
      const response = await axios.get(`${API_URL}/admin/phones/${phoneId}`, {
        headers: { "X-Admin-Token": adminToken },
      });
      setForm(Object.fromEntries(
        Object.entries(response.data).filter(
          ([key]) => !["phone_id", "rating", "memory"].includes(key)
        )
          .map(([key, value]) => [key, value == null ? "" : String(value)])
      ));
    } catch (requestError) {
      setError(getErrorMessage(requestError, language));
    } finally {
      setBusy(false);
    }
  };

  // Create the first admin, then move to sign-in; reset is a separate operation.
  const signUp = async (event) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      setError(text.passwordMismatch);
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await axios.post(`${API_URL}/admin/signup`, {
        full_name: fullName,
        email,
        password,
      });
      setAccountConfigured(true);
      setAuthMode("signin");
      setPassword("");
      setConfirmPassword("");
      setNotice(text.accountCreated);
    } catch (requestError) {
      setError(getErrorMessage(requestError, language));
    } finally {
      setBusy(false);
    }
  };

  // Exchange admin credentials for the session token held by the parent app.
  const signIn = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await axios.post(`${API_URL}/admin/login`, { email, password });
      onAuthenticated(response.data.access_token);
      setPassword("");
    } catch (requestError) {
      setError(getErrorMessage(requestError, language));
    } finally {
      setBusy(false);
    }
  };

  // Use the selected ID to choose between creating a phone and updating one.
  const savePhone = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    // Convert number inputs from browser text to numbers before sending the phone.
    const payload = {
      ...form,
      price_usd: Number(form.price_usd),
      ram_gb: Number(form.ram_gb),
      storage_gb: Number(form.storage_gb),
      battery_mah: Number(form.battery_mah),
      refresh_rate_hz: Number(form.refresh_rate_hz),
    };
    try {
      const response = selectedPhoneId
        ? await axios.put(`${API_URL}/admin/phones/${selectedPhoneId}`, payload, {
            headers: { "X-Admin-Token": adminToken },
          })
        : await axios.post(`${API_URL}/admin/phones`, payload, {
            headers: { "X-Admin-Token": adminToken },
          });
      setSelectedPhoneId(String(response.data.phone_id));
      setNotice(selectedPhoneId ? text.updated : text.added);
      const listResponse = await axios.get(`${API_URL}/admin/phones`, {
        headers: { "X-Admin-Token": adminToken },
      });
      setPhones(listResponse.data.items);
      try {
        await onCatalogChange();
      } catch (requestError) {
        setError(`${text.catalogRefreshFailed} ${getErrorMessage(requestError, language)}`);
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError, language));
    } finally {
      setBusy(false);
    }
  };

  // Confirm before deleting, then refresh both the editor and finder catalog.
  const deletePhone = async () => {
    if (!selectedPhoneId || !window.confirm(text.confirmDelete)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await axios.delete(`${API_URL}/admin/phones/${selectedPhoneId}`, {
        headers: { "X-Admin-Token": adminToken },
      });
      setPhones((currentPhones) => currentPhones.filter((phone) => String(phone.phone_id) !== selectedPhoneId));
      beginNewPhone();
      setNotice(text.deleted);
      try {
        await onCatalogChange();
      } catch (requestError) {
        setError(`${text.catalogRefreshFailed} ${getErrorMessage(requestError, language)}`);
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError, language));
    } finally {
      setBusy(false);
    }
  };

  const updateForm = (event) => {
    setForm((currentForm) => ({ ...currentForm, [event.target.name]: event.target.value }));
  };

  const clearNewPhoneForm = () => {
    setForm({ ...emptyPhone });
    setError("");
    setNotice("");
  };

  return (
    <div className="admin-screen">
      <header className="topbar">
        <a className="wordmark" href="#admin" onClick={(event) => event.preventDefault()}>
          <span className="wordmark-mark">M</span><span>MELA</span>
        </a>
        <div className="admin-nav">
          <div className="language-switch" aria-label={text.language}>
            <button type="button" className={language === "en" ? "active" : ""} onClick={() => onLanguageChange("en")}>EN</button>
            <button type="button" className={language === "am" ? "active" : ""} onClick={() => onLanguageChange("am")}>አማ</button>
          </div>
          <button type="button" className="clear-button" onClick={onBack}>{text.finder}</button>
          {adminToken && (
            <button
              type="button"
              className="clear-button"
              onClick={async () => {
                try {
                  await axios.post(`${API_URL}/admin/logout`, null, {
                    headers: { "X-Admin-Token": adminToken },
                  });
                } catch (requestError) {
                  setError(getErrorMessage(requestError, language));
                } finally {
                  onAuthenticated("");
                }
              }}
            >
              {text.signOut}
            </button>
          )}
        </div>
      </header>
      <main className={`admin-content ${adminToken ? "admin-content-authenticated" : ""}`}>
        {!adminToken ? (
          authMode === "loading" ? (
            <section className={`admin-login ${language === "am" ? "amharic" : ""}`}><p>{text.checking}</p></section>
          ) : (
            <section className={`admin-login ${language === "am" ? "amharic" : ""}`}>
              <p className="eyebrow">{text.eyebrow}</p>
              <h1>{authMode === "signup" ? text.createAccount : text.signInTitle}</h1>
              <p>
                {authMode === "signup"
                  ? text.signupHint
                  : text.signinHint}
              </p>
              <form onSubmit={authMode === "signup" ? signUp : signIn}>
                {authMode === "signup" && (
                  <>
                    <label htmlFor="admin-full-name">{text.fullName}</label>
                    <input
                      autoComplete="name"
                      id="admin-full-name"
                      type="text"
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      minLength="2"
                      maxLength="120"
                      required
                    />
                  </>
                )}
                <label htmlFor="admin-email">{text.email}</label>
                <input
                  autoComplete="username"
                  id="admin-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  maxLength="254"
                  required
                />
                <label htmlFor="admin-password">{text.password}</label>
                <input
                  autoComplete={authMode === "signup" ? "new-password" : "current-password"}
                  id="admin-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={authMode === "signup" ? "8" : undefined}
                  required
                />
                {authMode === "signup" && (
                  <>
                    <label htmlFor="admin-confirm-password">{text.confirmPassword}</label>
                    <input
                      autoComplete="new-password"
                      id="admin-confirm-password"
                      type="password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      minLength="8"
                      required
                    />
                  </>
                )}
                {error && <p className="error-message" role="alert">{error}</p>}
                {notice && <p className="admin-notice" role="status">{notice}</p>}
                <button className="search-button" type="submit" disabled={busy}>
                  {busy ? text.wait : authMode === "signup" ? text.signup : text.signin}
                </button>
              </form>
              {/* Only offer the signup/sign-in switch before an admin exists. */}
              {accountConfigured === false && (
                <p className="admin-auth-switch">
                  {authMode === "signup" ? text.alreadyAccount : text.needAccount}
                  <button type="button" onClick={() => {
                    setAuthMode(authMode === "signup" ? "signin" : "signup");
                    setPassword("");
                    setConfirmPassword("");
                    setError("");
                    setNotice("");
                  }}>
                    {authMode === "signup" ? text.signin : text.signup}
                  </button>
                </p>
              )}
            </section>
          )
        ) : (
          <>
            <div className={`admin-heading ${language === "am" ? "amharic" : ""}`}>
              <div>
                <p className="eyebrow">{text.catalogEyebrow}</p>
                <h1>{text.manage}</h1>
                <p>{phones.length.toLocaleString()} {text.catalogEntries}</p>
              </div>
              <button className="welcome-primary" type="button" onClick={beginNewPhone}>{text.addPhone}</button>
            </div>
            <div className="admin-editor">
              <aside className="admin-selector">
                <h2>{text.findPhone}</h2>
                <label htmlFor="phone-filter">{text.searchModel}</label>
                <input
                  id="phone-filter"
                  type="search"
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                  placeholder={text.searchModel}
                />
                <select id="phone-select" size="14" value={selectedPhoneId} onChange={selectPhone}>
                  <option value="">{text.newPhone}</option>
                  {sortedPhones.map((phone) => (
                    <option key={phone.phone_id} value={phone.phone_id}>
                      {phone.model}
                    </option>
                  ))}
                </select>
              </aside>
              <form className={`admin-form ${language === "am" ? "amharic" : ""}`} onSubmit={savePhone}>
                <h2>{selectedPhoneId ? `${text.editPhone} #${selectedPhoneId}` : text.newPhone}</h2>
                <div className="admin-form-grid">
                  {fields.map(([name, label, type, required]) => (
                    <div className="filter-field" key={name}>
                      <label htmlFor={`admin-${name}`}>{text[label]}</label>
                      {type === "select" ? (
                        <>
                          <select
                            id={`admin-${name}`}
                            name={name}
                            value={form[name]}
                            onChange={updateForm}
                            required={required}
                          >
                            {["Budget", "Mid-Range", "Flagship"].map((tier) => (
                              <option key={tier} value={tier}>
                                {tier} ({seriesTierExamples[tier]})
                              </option>
                            ))}
                          </select>
                        </>
                      ) : (
                        <input
                          id={`admin-${name}`}
                          name={name}
                          type={type}
                          step={name === "price_usd" ? "0.01" : "1"}
                          min={name === "price_usd" ? "0.01" : "1"}
                          list={
                            (options[datasetOptionsByField[name]] || []).length
                              ? `admin-${name}-options`
                              : undefined
                          }
                          value={form[name]}
                          onChange={updateForm}
                          required={required}
                        />
                      )}
                    </div>
                  ))}
                  {Object.entries(datasetOptionsByField).map(([name, optionKey]) => (
                    (options[optionKey] || []).length > 0 && (
                      <datalist id={`admin-${name}-options`} key={name}>
                        {options[optionKey].map((value) => (
                          <option key={value} value={value} />
                        ))}
                      </datalist>
                    )
                  ))}
                  {sensorChoices.map(([name, label, choices]) => (
                    <div className="filter-field" key={name}>
                      <label htmlFor={`admin-${name}`}>{label}</label>
                      <select id={`admin-${name}`} name={name} value={form[name]} onChange={updateForm}>
                        {choices.map((value) => (
                          <option key={value} value={value}>
                            {value === "Yes" ? text.yes : value === "No" ? text.no : text.notListed}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                {error && <p className="error-message" role="alert">{error}</p>}
                {notice && <p className="admin-notice" role="status">{notice}</p>}
                <div className="admin-form-actions">
                  <button className="search-button" type="submit" disabled={busy}>
                    {busy ? text.saving : selectedPhoneId ? text.save : text.addToDataset}
                  </button>
                  {!selectedPhoneId && (
                    <button
                      className="clear-button"
                      type="button"
                      onClick={clearNewPhoneForm}
                      disabled={busy}
                    >
                      {text.clearForm}
                    </button>
                  )}
                  {selectedPhoneId && (
                    <button className="admin-delete" type="button" onClick={deletePhone} disabled={busy}>{text.delete}</button>
                  )}
                </div>
              </form>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default AdminPanel;
