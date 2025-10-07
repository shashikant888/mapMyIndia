require('dotenv').config();
const express = require('express');
const axios = require('axios');

const app = express();
app.use(express.json());

const MAP_KEY = process.env.MAPMYINDIA_KEY; // preferred simple key approach
const CLIENT_ID = process.env.MAPMYINDIA_CLIENT_ID;
const CLIENT_SECRET = process.env.MAPMYINDIA_CLIENT_SECRET;

if (!MAP_KEY && !(CLIENT_ID && CLIENT_SECRET)) {
  console.warn('Warning: No MAPMYINDIA_KEY or CLIENT_ID/CLIENT_SECRET set. Please set in .env');
}

/**
 * Simple helper: if you use OAuth client credentials, implement token fetch here.
 * Many MapmyIndia endpoints still allow key in path: /advancedmaps/v1/<key>/rev_geocode?lat=..&lng=..
 * If your account requires OAuth, replace calls to include Bearer token.
 */
async function getOAuthTokenIfNeeded() {
  if (!CLIENT_ID || !CLIENT_SECRET) return null;
  // Example token endpoint — check your MapmyIndia dashboard for exact token URL if required.
  const tokenUrl = 'https://outpost.mapmyindia.com/api/security/oauth/token'; // older endpoint; verify with your account docs
  try {
    const params = new URLSearchParams();
    params.append('grant_type', 'client_credentials');
    const auth = { username: CLIENT_ID, password: CLIENT_SECRET };
    const res = await axios.post(tokenUrl, params.toString(), {
      auth,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    });
    return res.data.access_token;
  } catch (err) {
    console.error('Could not fetch OAuth token (this may be fine if you use MAPMYINDIA_KEY):', err?.response?.data || err.message);
    return null;
  }
}

/**
 * 1) /current-location
 * Body: { lat: number, lng: number }
 * Response: { lat, lng, address: {...} }
 */
app.post('/current-location', async (req, res) => {
  try {
    const { lat, lng } = req.body;
    if (lat == null || lng == null) return res.status(400).json({ error: 'lat and lng required' });

    // prefer simple key-in-path approach
    if (!MAP_KEY) {
      // fallback: try OAuth
      const token = await getOAuthTokenIfNeeded();
      if (!token) return res.status(500).json({ error: 'No valid MapmyIndia credentials found' });
      // call reverse geocode with Bearer token (example)
      const url = `https://apis.mapmyindia.com/advancedmaps/v1/rev_geocode?lat=${lat}&lng=${lng}`;
      const apiRes = await axios.get(url, { headers: { Authorization: `Bearer ${token}` } });
      const parsed = apiRes.data;
      return res.json({ lat, lng, raw: parsed });
    }

    const url = `https://apis.mapmyindia.com/advancedmaps/v1/${MAP_KEY}/rev_geocode?lat=${lat}&lng=${lng}`;
    const apiRes = await axios.get(url);
    // mapmyindia returns structured fields; adapt parsing per your account's response format
    const result = apiRes.data;

    // Example mapping — adjust to match returned fields exactly.
    const addressObj = {
      formattedAddress: result.results?.[0]?.formatted_address || null,
      house: result.results?.[0]?.house || null,
      street: result.results?.[0]?.street || null,
      locality: result.results?.[0]?.locality || null,
      city: result.results?.[0]?.city || result.results?.[0]?.district || null,
      state: result.results?.[0]?.state || null,
      country: result.results?.[0]?.country || 'India',
      pincode: result.results?.[0]?.pincode || null,
      landmark: result.results?.[0]?.landmark || null,
      raw: result
    };

    res.json({ lat, lng, address: addressObj });
  } catch (err) {
    console.error(err?.response?.data || err.message);
    res.status(500).json({ error: 'reverse geocode failed', details: err?.response?.data || err.message });
  }
});


/**
 * 2) /driving-distance
 * Body: { from: { lat, lng }, to: { lat, lng } }
 * Response: { distanceMeters, durationSeconds, route: <raw> }
 */
app.post('/driving-distance', async (req, res) => {
  try {
    const { from, to } = req.body;
    if (!from || !to || from.lat == null || from.lng == null || to.lat == null || to.lng == null) {
      return res.status(400).json({ error: 'from and to coordinates required' });
    }

    // const token = await getOAuthTokenIfNeeded();
    //get from - https://auth.mappls.com/console/#/home/dashboard/applications
    const token = ''; //test_app Static Key

    console.log("token: ", token);
    if (!token)
      return res
        .status(500)
        .json({ error: "No valid MapmyIndia credentials found" });
    // use route API with token
    const url = `https://route.mappls.com/route/dm/distance_matrix/driving/${from.lat},${from.lng};${to.lat},${to.lng}?access_token=${token}`;
    const apiRes = await axios.get(url, {
    //   headers: { Authorization: `Bearer ${token}` },
    });
    return res.json({ raw: apiRes.data });

  } catch (err) {
    console.error(err?.response?.data || err.message);
    res.status(500).json({
      error: 'driving distance failed',
      details: err?.response?.data || err.message
    });
  }
});


app.get('/location-from-ip', async (req, res) => {
  try {
    const ipResp = await axios.get('https://ipapi.co/json/');
    res.json(ipResp.data)
  } catch (err) {
    console.error(err?.response?.data || err.message);
    res.status(500).json({
      error: 'Failed to fetch location from IP',
      details: err?.response?.data || err.message
    });
  }
});


const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
