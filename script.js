const GOOGLE_MAPS_API_KEY = "YOUR_GOOGLE_MAPS_API_KEY"; // 
const GEOCODE_ROOT = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_ROOT = "https://api.open-meteo.com/v1/forecast";

const state = {
  unit: "metric",
  lastQuery: { type: "city", value: "New Delhi" },
};

const elements = {
  searchForm: document.querySelector("#searchForm"),
  cityInput: document.querySelector("#cityInput"),
  locationButton: document.querySelector("#locationButton"),
  status: document.querySelector("#status"),
  currentWeather: document.querySelector("#currentWeather"),
  forecastSection: document.querySelector("#forecastSection"),
  weatherVisual: document.querySelector("#weatherVisual"),
  locationName: document.querySelector("#locationName"),
  condition: document.querySelector("#condition"),
  temperature: document.querySelector("#temperature"),
  feelsLike: document.querySelector("#feelsLike"),
  humidity: document.querySelector("#humidity"),
  wind: document.querySelector("#wind"),
  pressure: document.querySelector("#pressure"),
  updatedAt: document.querySelector("#updatedAt"),
  forecastGrid: document.querySelector("#forecastGrid"),
  unitButtons: document.querySelectorAll(".unit-button"),
};

const weatherCodes = {
  0: ["Clear sky", "☀"],
  1: ["Mainly clear", "🌤"],
  2: ["Partly cloudy", "⛅"],
  3: ["Overcast", "☁"],
  45: ["Fog", "🌫"],
  48: ["Depositing rime fog", "🌫"],
  51: ["Light drizzle", "🌦"],
  53: ["Moderate drizzle", "🌦"],
  55: ["Dense drizzle", "🌧"],
  56: ["Light freezing drizzle", "🌧"],
  57: ["Dense freezing drizzle", "🌧"],
  61: ["Slight rain", "🌧"],
  63: ["Moderate rain", "🌧"],
  65: ["Heavy rain", "🌧"],
  66: ["Light freezing rain", "🌧"],
  67: ["Heavy freezing rain", "🌧"],
  71: ["Slight snow", "🌨"],
  73: ["Moderate snow", "🌨"],
  75: ["Heavy snow", "❄"],
  77: ["Snow grains", "❄"],
  80: ["Slight rain showers", "🌦"],
  81: ["Moderate rain showers", "🌧"],
  82: ["Violent rain showers", "⛈"],
  85: ["Slight snow showers", "🌨"],
  86: ["Heavy snow showers", "❄"],
  95: ["Thunderstorm", "⛈"],
  96: ["Thunderstorm with slight hail", "⛈"],
  99: ["Thunderstorm with heavy hail", "⛈"],
};

function setStatus(message, type = "info") {
  elements.status.textContent = message;
  elements.status.classList.toggle("error", type === "error");
}

function setLoading(isLoading) {
  const buttons = [
    elements.searchForm.querySelector("button[type='submit']"),
    elements.locationButton,
    ...elements.unitButtons,
  ];
  buttons.forEach((button) => {
    button.disabled = isLoading;
  });
}

function unitSymbol() {
  return state.unit === "metric" ? "C" : "F";
}

function windUnit() {
  return state.unit === "metric" ? "km/h" : "mph";
}

function formatTemp(value) {
  return `${Math.round(value)}°${unitSymbol()}`;
}

function weatherInfo(code) {
  return weatherCodes[code] || ["Weather data", "◌"];
}

async function fetchJson(url) {
  const response = await fetch(url);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.reason || "Weather request failed.");
  }

  return data;
}

/**
 * Resolves location name using Google Maps Geocoding API for coordinates,
 * or Open-Meteo Geocoding for search queries.
 */
async function resolvePlace(query) {
  if (query.type === "coords") {
    try {
      // Get location details via Google Maps Geocoding API
      const googleUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${query.lat},${query.lon}&key=${GOOGLE_MAPS_API_KEY}`;
      const response = await fetch(googleUrl);
      const data = await response.json();

      if (data.status === "OK" && data.results.length > 0) {
        return {
          latitude: query.lat,
          longitude: query.lon,
          label: data.results[0].formatted_address,
        };
      }
    } catch (e) {
      console.warn("Google Maps Geocoding unavailable, using fallback name.");
    }

    return {
      latitude: query.lat,
      longitude: query.lon,
      label: "Selected Google Location",
    };
  }

  const url = new URL(GEOCODE_ROOT);
  url.searchParams.set("name", query.value);
  url.searchParams.set("count", "1");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");

  const data = await fetchJson(url);
  const place = data.results?.[0];

  if (!place) {
    throw new Error(`No weather location found for "${query.value}".`);
  }

  return {
    latitude: place.latitude,
    longitude: place.longitude,
    label: [place.name, place.admin1, place.country].filter(Boolean).join(", "),
  };
}

async function fetchForecast(place) {
  const url = new URL(FORECAST_ROOT);
  url.searchParams.set("latitude", place.latitude);
  url.searchParams.set("longitude", place.longitude);
  url.searchParams.set("current", [
    "temperature_2m",
    "relative_humidity_2m",
    "apparent_temperature",
    "is_day",
    "weather_code",
    "pressure_msl",
    "wind_speed_10m",
  ].join(","));
  url.searchParams.set("daily", [
    "weather_code",
    "temperature_2m_max",
    "temperature_2m_min",
  ].join(","));
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("forecast_days", "5");

  if (state.unit === "imperial") {
    url.searchParams.set("temperature_unit", "fahrenheit");
    url.searchParams.set("wind_speed_unit", "mph");
  } else {
    url.searchParams.set("wind_speed_unit", "kmh");
  }

  return fetchJson(url);
}

async function loadWeather(query) {
  state.lastQuery = query;
  setLoading(true);
  setStatus("Loading live weather...");

  try {
    const place = await resolvePlace(query);
    const forecast = await fetchForecast(place);
    renderCurrent(place, forecast.current);
    renderForecast(forecast.daily);
    setStatus("");
  } catch (error) {
    elements.currentWeather.hidden = true;
    elements.forecastSection.hidden = true;
    setStatus(error.message, "error");
  } finally {
    setLoading(false);
  }
}

function renderCurrent(place, current) {
  const [description, icon] = weatherInfo(current.weather_code);
  elements.weatherVisual.textContent = icon;
  elements.locationName.textContent = place.label;
  elements.condition.textContent = description;
  elements.temperature.textContent = formatTemp(current.temperature_2m);
  elements.feelsLike.textContent = `Feels like ${formatTemp(current.apparent_temperature)}`;
  elements.humidity.textContent = `${current.relative_humidity_2m}%`;
  elements.wind.textContent = `${Math.round(current.wind_speed_10m)} ${windUnit()}`;
  elements.pressure.textContent = `${Math.round(current.pressure_msl)} hPa`;
  elements.currentWeather.hidden = false;
}

function renderForecast(daily) {
  const days = daily.time.map((date, index) => {
    const [description, icon] = weatherInfo(daily.weather_code[index]);
    return {
      label: new Date(`${date}T12:00:00`).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }),
      min: daily.temperature_2m_min[index],
      max: daily.temperature_2m_max[index],
      condition: description,
      icon,
    };
  });

  elements.forecastGrid.innerHTML = days.map((day) => `
    <article class="forecast-card">
      <div>
        <p class="forecast-day">${day.label}</p>
        <div class="forecast-icon" aria-hidden="true">${day.icon}</div>
      </div>
      <p class="forecast-condition">${day.condition}</p>
      <p class="forecast-temp">
        <span>${formatTemp(day.max)}</span>
        <span>${formatTemp(day.min)}</span>
      </p>
    </article>
  `).join("");
  elements.updatedAt.textContent = `Updated ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
  elements.forecastSection.hidden = false;
}

/**
 * Handler for "Use Location" button:
 * Fetches geolocation coordinates and resolves the exact location via Google Maps Geocoding.
 */
function getGoogleLocation() {
  if (!navigator.geolocation) {
    setStatus("Geolocation is not supported by your browser.", "error");
    return;
  }

  setLoading(true);
  setStatus("Fetching location from Google Maps...");

  navigator.geolocation.getCurrentPosition(
    (position) => {
      loadWeather({
        type: "coords",
        lat: position.coords.latitude,
        lon: position.coords.longitude,
      });
    },
    (error) => {
      setLoading(false);
      setStatus("Location access was blocked or unavailable.", "error");
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
  );
}

// Event Listeners
elements.searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const city = elements.cityInput.value.trim();
  if (city) {
    loadWeather({ type: "city", value: city });
  }
});

elements.locationButton.addEventListener("click", getGoogleLocation);

elements.unitButtons.forEach((button) => {
  button.addEventListener("click", () => {
    state.unit = button.dataset.unit;
    elements.unitButtons.forEach((item) => item.classList.toggle("active", item === button));
    loadWeather(state.lastQuery);
  });
});

// Load default city on initial boot
loadWeather(state.lastQuery);
// Global Map variables
let googleMap = null;
let selectedMarker = null;
let chosenCoords = null;

// New DOM references
const mapModal = document.querySelector("#mapModal");
const closeMapBtn = document.querySelector("#closeMapBtn");
const confirmLocationBtn = document.querySelector("#confirmLocationBtn");

/**
 * Google Maps initialized and shown inside Modal
 */
function openMapModal() {
  mapModal.hidden = false;

  // Initial center (Default: New Delhi)
  const defaultCenter = { lat: 28.6139, lng: 77.209 };

  if (!googleMap) {
    googleMap = new google.maps.Map(document.getElementById("map"), {
      center: defaultCenter,
      zoom: 6,
    });

    // Map click event
    googleMap.addListener("click", (e) => {
      placeMarker(e.latLng);
    });
  }

  // Set initial marker center
  placeMarker(defaultCenter);
}

function placeMarker(location) {
  if (selectedMarker) {
    selectedMarker.setPosition(location);
  } else {
    selectedMarker = new google.maps.Marker({
      position: location,
      map: googleMap,
      draggable: true,
    });
  }

  chosenCoords = {
    lat: typeof location.lat === "function" ? location.lat() : location.lat,
    lon: typeof location.lng === "function" ? location.lng() : location.lng,
  };
}

// Map Modal Handlers
elements.locationButton.addEventListener("click", openMapModal);

closeMapBtn.addEventListener("click", () => {
  mapModal.hidden = true;
});

confirmLocationBtn.addEventListener("click", () => {
  if (chosenCoords) {
    mapModal.hidden = true;
    loadWeather({
      type: "coords",
      lat: chosenCoords.lat,
      lon: chosenCoords.lon,
    });
  }
});