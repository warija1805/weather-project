// === config ===
const API_KEY = "c608c654ddbd8dd5f54ceef0ec994775"; // <- put your key
const OWM_ICON = (icon) => `https://openweathermap.org/img/wn/${icon}@2x.png`;

const $ = (id) => document.getElementById(id);
const app = document.body;
const cityInput = $("cityInput"), searchBtn = $("searchBtn"), geoBtn = $("geoBtn");
const unitToggle = $("unitToggle"), unitLabel = $("unitLabel"), soundBtn = $("soundBtn");
const cityEl = $("city"), descEl = $("desc"), tempVal = $("tempVal"), tempUnit = $("tempUnit");
const humidityEl = $("humidity"), windEl = $("wind"), feelEl = $("feel"), iconImg = $("icon");
const forecastEl = $("forecast"), loader = $("loader"), advice = $("advice"), localtime = $("localtime");
const fireflies = $("fireflies"), rain = $("rain"), snow = $("snow"), leaves = $("leaves");

let useC = true;
let lastShownK = null;
let audio, audioOn = false;

// === utilities ===
const showLoader = (b) => loader.hidden = !b;
const k2c = (k) => Math.round(k - 273.15);
const k2f = (k) => Math.round((k - 273.15) * 9/5 + 32);
const fmtTemp = (k) => useC ? k2c(k) : k2f(k);
const fetchJSON = (u) => fetch(u).then(r => r.json());

// === animations / particles ===
function spawnFireflies(n=14){
  fireflies.innerHTML = "";
  for(let i=0;i<n;i++){
    const d = document.createElement("div");
    d.className = "firefly";
    d.style.left = Math.random()*100 + "%";
    d.style.top = Math.random()*70 + "%";
    d.style.animationDuration = 3.5 + Math.random()*3 + "s";
    fireflies.appendChild(d);
  }
}
function spawnRain(n=120){
  rain.className = "rain";
  rain.innerHTML = "";
  for(let i=0;i<n;i++){
    const d = document.createElement("div");
    d.className = "drop";
    d.style.left = Math.random()*100 + "%";
    d.style.top = -Math.random()*120 + "px";
    d.style.animationDuration = 0.7 + Math.random()*0.8 + "s";
    d.style.height = 10 + Math.random()*16 + "px";
    rain.appendChild(d);
  }
}
function spawnSnow(n=60){
  snow.className = "snow";
  snow.innerHTML = "";
  for(let i=0;i<n;i++){
    const d = document.createElement("div");
    d.className = "flake";
    d.style.left = Math.random()*100 + "%";
    d.style.top = -Math.random()*160 + "px";
    d.style.animationDuration = 6 + Math.random()*5 + "s";
    d.style.width = d.style.height = 5 + Math.random()*8 + "px";
    snow.appendChild(d);
  }
}
function spawnLeaves(n=24){
  leaves.className = "leaves";
  leaves.innerHTML = "";
  for(let i=0;i<n;i++){
    const d = document.createElement("div");
    d.className = "leaf";
    d.style.left = Math.random()*100 + "%";
    d.style.top = -Math.random()*80 + "px";
    d.style.animationDuration = 3 + Math.random()*4 + "s";
    leaves.appendChild(d);
  }
}
function clearEffects(){ rain.innerHTML = ""; snow.innerHTML=""; leaves.innerHTML=""; }

// parallax on mouse
const layers = Array.from(document.querySelectorAll(".layer"));
window.addEventListener("mousemove",(e)=>{
  const x = (e.clientX / window.innerWidth - .5);
  const y = (e.clientY / window.innerHeight - .5);
  layers.forEach(l=>{
    const depth = parseFloat(l.dataset.depth||0.2);
    l.style.transform = `translateX(calc(-50% + ${-x*30*depth}px)) translateY(${y*20*depth}px)`;
  });
});

// === scene & advice ===
function setScene(main, isNight, tK, wind){
  app.classList.toggle("night", !!isNight);
  clearEffects();
  spawnFireflies(isNight ? 16 : 8);

  const m = main.toLowerCase();
  let adviceText = "A gentle day — enjoy the view.";
  if(m.includes("rain")){
    spawnRain(140);
    adviceText = "It’s rainy — Totoro says: take an umbrella ☔";
  }else if(m.includes("snow")){
    spawnSnow(80);
    adviceText = "Snowfall! Wrap a scarf and sip something warm ❄️";
  }else if(m.includes("cloud")){
    spawnLeaves(16);
    adviceText = "Clouds drifting by — Catbus might pass soon ☁️";
  }else if(m.includes("clear")){
    adviceText = (k2c(tK) > 28) ? "Sunny & warm — Calcifer says: hydrate 🔥" : "Sun-kissed skies — perfect for a stroll 🌤";
  }
  if(wind && wind > 8) adviceText += " (Breezy!)";

  advice.textContent = adviceText;
  advice.animate([{opacity:0,transform:"translateY(8px)"},{opacity:1,transform:"translateY(0)"}],{duration:450,easing:"ease-out"});
}

// animated number for temp
function animateTemp(newK){
  const from = (lastShownK==null) ? newK : lastShownK;
  const start = performance.now(), dur = 600;
  const fromV = fmtTemp(from), toV = fmtTemp(newK);
  function step(t){
    const p = Math.min(1,(t-start)/dur);
    const v = Math.round(fromV + (toV-fromV)*p);
    tempVal.textContent = v;
    if(p<1) requestAnimationFrame(step);
    else lastShownK = newK;
  }
  requestAnimationFrame(step);
  tempUnit.textContent = useC ? "°C" : "°F";
}

// build forecast cards (pick one reading around 12:00)
function aggregateForecast(list){
  const byDay = {};
  list.forEach(it=>{
    const d = new Date(it.dt*1000);
    const key = d.toISOString().slice(0,10);
    (byDay[key] ||= []).push(it);
  });
  const keys = Object.keys(byDay).slice(0,5);
  return keys.map(k=>{
    const arr = byDay[k];
    const noon = arr.reduce((best,cur)=>{
      const h = new Date(cur.dt*1000).getHours();
      return Math.abs(h-12) < Math.abs((new Date(best.dt*1000).getHours())-12) ? cur : best;
    }, arr[0]);
    return {date:k, main:noon.weather[0].main, icon:noon.weather[0].icon, t:noon.main.temp};
  });
}
function drawForecast(days){
  forecastEl.innerHTML = "";
  days.forEach(d=>{
    const el = document.createElement("div");
    el.className = "card";
    const day = new Date(d.date).toLocaleDateString(undefined,{weekday:"short"});
    el.innerHTML = `
      <div class="day">${day}</div>
      <img src="${OWM_ICON(d.icon)}" alt="">
      <div class="t">${fmtTemp(d.t)}°</div>
    `;
    forecastEl.appendChild(el);
  });
}

// === time helper for day/night ===
function computeLocal(dt, tz){
  const ms = (dt + tz) * 1000; // UTC epoch + offset
  return new Date(ms);
}

// === data fetch & render ===
async function loadCoords(lat,lon,labelHint){
  showLoader(true);
  try{
    const cur = await fetchJSON(`https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}`);
    const f = await fetchJSON(`https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${API_KEY}`);
    render(cur, f, labelHint);
  } catch(e){
    console.error(e);
    advice.textContent = "Could not fetch weather (check API key / network).";
  } finally { showLoader(false); }
}

function render(cur, forecastRes, nameHint){
  const k = cur.main.temp;
  cityEl.textContent = `${cur.name || nameHint || "—"}, ${cur.sys?.country || ""}`;
  descEl.textContent = cur.weather[0].description;
  humidityEl.textContent = `Hum: ${cur.main.humidity}%`;
  windEl.textContent = `Wind: ${cur.wind.speed} m/s`;
  feelEl.textContent = `Feels: ${fmtTemp(cur.main.feels_like)}°`;
  iconImg.src = OWM_ICON(cur.weather[0].icon);

  const local = computeLocal(cur.dt, cur.timezone);
  localtime.textContent = local.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});
  const hour = local.getUTCHours();
  const night = (hour < 6 || hour >= 19);

  animateTemp(k);
  setScene(cur.weather[0].main, night, k, cur.wind.speed);

  const days = aggregateForecast(forecastRes.list);
  drawForecast(days);
}

// === UI events ===
searchBtn.onclick = async ()=>{
  const q = cityInput.value.trim();
  if(!q) return;
  showLoader(true);
  try{
    const r = await fetchJSON(`https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(q)}&appid=${API_KEY}`);
    await loadCoords(r.coord.lat, r.coord.lon, q);
  } catch(e){
    advice.textContent = "City not found. Try another.";
  } finally { showLoader(false); }
};

geoBtn.onclick = ()=>{
  if(!navigator.geolocation){ advice.textContent = "Geolocation not supported"; return; }
  showLoader(true);
  navigator.geolocation.getCurrentPosition(
    p => loadCoords(p.coords.latitude, p.coords.longitude, "Your Location"),
    _ => { showLoader(false); advice.textContent = "Location permission denied"; }
  );
};

unitToggle.onchange = ()=>{
  useC = !unitToggle.checked;
  unitLabel.textContent = useC ? "°C" : "°F";
  // just re-trigger search to refresh values if a city is shown
  const shown = cityEl.textContent.split(",")[0];
  if(shown && shown !== "—") searchBtn.click();
};

// auto-refresh every 5 min
setInterval(()=>{
  const shown = cityEl.textContent.split(",")[0];
  if(shown && shown !== "—") searchBtn.click();
}, 300000);

// ambient sound (optional if you add ambient.mp3)
soundBtn.onclick = ()=>{
  audioOn = !audioOn;
  if(audioOn){
    if(!audio){ audio = document.getElementById("ambient"); }
    if(audio){ audio.volume = .45; audio.play(); }
    soundBtn.style.filter = "drop-shadow(0 0 8px #ffd28a)";
  }else{
    if(audio) audio.pause();
    soundBtn.style.filter = "none";
  }
};

// initial boot — geolocate or show a cute demo (Kyoto)
(async function init(){
  spawnFireflies(10);
  if(navigator.geolocation){
    navigator.geolocation.getCurrentPosition(
      pos => loadCoords(pos.coords.latitude, pos.coords.longitude, "Nearby"),
      _ => demo()
    );
  } else { demo(); }
})();

async function demo(){
  try{
    const r = await fetchJSON(`https://api.openweathermap.org/data/2.5/weather?q=Kyoto&appid=${API_KEY}`);
    await loadCoords(r.coord.lat, r.coord.lon, "Kyoto");
  } catch(e){ advice.textContent = "Type a city to begin"; }
}
