// First name, [21-09-2025 14:58]
// Dynamic Weather Dashboard
// - Uses Geolocation API
// - Uses OpenWeatherMap One Call (current + 7-day forecast)
// - Toggle between metric and imperial

const API_KEY = '4a38bb360bc3f48a4aebcc5bf2d3b172'; // <-- set your API key here
const appState = {
  units: 'metric' // metric or imperial
};

// DOM
const statusEl = document.getElementById('status');
const currentCard = document.getElementById('currentCard');
const forecastCard = document.getElementById('forecastCard');
const currentIcon = document.getElementById('currentIcon');
const currentTemp = document.getElementById('currentTemp');
const feelsLike = document.getElementById('feelsLike');
const currentDesc = document.getElementById('currentDesc');
const humidityEl = document.getElementById('humidity');
const windEl = document.getElementById('wind');
const pressureEl = document.getElementById('pressure');
const locationNameEl = document.getElementById('locationName');
const localTimeEl = document.getElementById('localTime');
const forecastList = document.getElementById('forecastList');

const unitSwitch = document.getElementById('unitSwitch');
const refreshBtn = document.getElementById('refreshBtn');
const searchBtn = document.getElementById('searchBtn');
const manualLocation = document.getElementById('manualLocation');

// utils
function setStatus(msg, isError=false){
  statusEl.textContent = msg || '';
  statusEl.style.color = isError ? 'salmon' : '';
}

function formatTemp(val){
  if (val === undefined || val === null) return '—';
  const rounded = Math.round(val);
  return `${rounded}°${appState.units === 'metric' ? 'C' : 'F'}`;
}
function formatDateFromUnix(ts, timezoneOffsetSeconds){
  // returns local time string (HH:MM) for location
  const utc = (ts + timezoneOffsetSeconds) * 1000;
  const d = new Date(utc);
  return d.toLocaleString(undefined, { hour: 'numeric', minute: '2-digit', weekday: 'short', day: 'numeric', month: 'short' });
}
function dayNameFromUnix(ts, timezoneOffsetSeconds){
  const utc = (ts + timezoneOffsetSeconds) * 1000;
  const d = new Date(utc);
  return d.toLocaleDateString(undefined, { weekday: 'short' });
}

function getIconUrl(iconCode){
  // OpenWeatherMap icons
  return `https //openweathermap.org/img/wn/${iconCode}@2x.png`;
}

// Main fetcher: uses One Call API (v2.5) which accepts lat,lon
async function fetchWeatherByCoords(lat, lon, label){
  if (!API_KEY || API_KEY.includes('REPLACE')) {
    setStatus('⚠️ Put your OpenWeatherMap API key into script.js (API_KEY).', true);
    return;
  }
  setStatus('Loading weather…');
  currentCard.hidden = true;
  forecastCard.hidden = true;

  try {
    const units = appState.units;
    // One Call API: current, hourly, daily
    const url = `https://api.openweathermap.org/data/2.5/onecall?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&units=${units}&exclude=minutely,alerts&appid=${API_KEY}`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error('Weather API error: ' + resp.status);
    const data = await resp.json();

    // Reverse-geocode to get a friendly name (optional) using OpenWeatherMap reverse geocoding
    let name = label || `Lat ${lat.toFixed(2)}, Lon ${lon.toFixed(2)}`;
    try{
      const rev = await fetch(`https://api.openweathermap.org/geo/1.0/reverse?lat=${lat}&lon=${lon}&limit=1&appid=${API_KEY}`);
      if (rev.ok){
        const revj = await rev.json();
        if (Array.isArray(revj) && revj.length) {
          const place = revj[0];
          name = `${place.name}${place.state ? ', '+place.state : ''}${place.country ? ', '+place.country : ''}`;
        }
      }
    }catch(e){
      // ignore reverse geocode failures
    }

    renderCurrent(data, name);
    renderForecast(data);
    setStatus('');
  } catch (err) {
    console.error(err);
    setStatus('Failed to load weather. ' + (err.message || ''), true);
  }
}

// Render functions
function renderCurrent(data, label){
  const cur = data.current;
  const tzOffset = data.timezone_offset || 0;
  locationNameEl.textContent = label;
  localTimeEl.textContent = formatDateFromUnix(cur.dt,tzOffset);
  currentIcon.src = getIconUrl(cur.weather[0].icon);
  currentIcon.alt = cur.weather[0].description || 'weather icon';
  currentTemp.textContent = formatTemp(cur.temp);
  feelsLike.textContent = `Feels like ${formatTemp(cur.feels_like)}`;
  currentDesc.textContent = cur.weather[0].description || '';
  humidityEl.textContent = cur.humidity;
  windEl.textContent = `${cur.wind_speed} ${appState.units === 'metric' ? 'm/s' : 'mph'}`;
  pressureEl.textContent = cur.pressure;
  currentCard.hidden = false;
}

function renderForecast(data){
  const days = data.daily || [];
  const tzOffset = data.timezone_offset || 0;
  forecastList.innerHTML = '';
  // Show next 7 days (including today)
  days.slice(0, 7).forEach(day => {
    const item = document.createElement('div');
    item.className = 'forecast-item';
    const dayName = dayNameFromUnix(day.dt, tzOffset);
    const icon = day.weather?.[0]?.icon || '01d';
    const desc = day.weather?.[0]?.description || '';
    const max = day.temp?.max;
    const min = day.temp?.min;

    item.innerHTML = `
      <div class="day">${dayName}</div>
      <img src="${getIconUrl(icon)}" alt="${desc}" />
      <div class="small" title="${desc}">${desc}</div>
      <div style="margin-top:8px;font-weight:600">${formatTemp(max)} / <span style="font-weight:400">${formatTemp(min)}</span></div>
    `;
    forecastList.appendChild(item);
  });
  forecastCard.hidden = false;
}

// Get geolocation and fetch weather
function fetchForCurrentLocation(){
  if (!navigator.geolocation){
    setStatus('Geolocation not supported. Enter a location manually above.', true);
    return;
  }
  setStatus('Requesting location…');
  navigator.geolocation.getCurrentPosition(
    pos => {
      const { latitude, longitude } = pos.coords;
      fetchWeatherByCoords(latitude, longitude, 'Your location');
    },
    err => {
      setStatus('Location permission denied or unavailable. Enter a city or coordinates manually.', true);
    },
    { timeout: 15000 }
  );
}

// Search handler: manual city or lat,lon
async function fetchByQuery(q){
  if (!q) return;
  setStatus('Resolving location…');
  try {
    // If user provided coordinates as "lat,lon"
    if (/^\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*$/.test(q)){
      const [latStr, lonStr] = q.split(',').map(s => s.trim());
      const lat = parseFloat(latStr), lon = parseFloat(lonStr);
      fetchWeatherByCoords(lat, lon, `Lat ${lat.toFixed(2)}, Lon ${lon.toFixed(2)}`);
      return;
    }
    // Use OpenWeatherMap Geocoding API to get lat/lon
    const geourl = `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(q)}&limit=1&appid=${API_KEY}`;
    const gresp = await fetch(geourl);
    if (!gresp.ok) throw new Error('Location lookup failed');
    const gj = await gresp.json();
    if (!gj || !gj.length) throw new Error('Location not found');
    const place = gj[0];
    fetchWeatherByCoords(place.lat, place.lon, `${place.name}${place.state ? ', '+place.state : ''}, ${place.country}`);
  } catch (err) {
    console.error(err);
    setStatus('Could not find that location.', true);
  }
}

// Event listeners
unitSwitch.addEventListener('change', () => {
  appState.units = unitSwitch.checked ? 'imperial' : 'metric';
  // Immediately re-fetch with same displayed location if possible:
  // If we have a visible location, try to use reverse geocoded name to perform same lat/lon
  // Best effort: read locationName and manualLocation
  const locText = locationNameEl.textContent;
  const manual = manualLocation.value.trim();
  if (manual) {
    fetchByQuery(manual);
  } else {
    // Try to use current displayed coordinates by parsing latlon from status if available (not stored)
    // Simpler: re-run geolocation
    fetchForCurrentLocation();
  }
});

refreshBtn.addEventListener('click', () => {
  const manual = manualLocation.value.trim();
  if (manual) fetchByQuery(manual);
  else fetchForCurrentLocation();
});

searchBtn.addEventListener('click', () => {
  const q = manualLocation.value.trim();
  if (!q) {
    setStatus('Type a city or "lat,lon".', true);

// First name, [21-09-2025 14:58]
return;
  }
  fetchByQuery(q);
});

manualLocation.addEventListener('keydown', (e)=>{
  if (e.key === 'Enter') searchBtn.click();
});

// initial load
window.addEventListener('load', () => {
  // default units = metric (unitSwitch unchecked)
  unitSwitch.checked = false;
  // try to fetch current location
  fetchForCurrentLocation();
});