const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");
const { createServer, normalizeFlight, validateCriteria } = require("./server");

function validCriteria() {
  return {
    tripType: "one-way",
    origin: "Berlin",
    destination: "Lisbon",
    departureDate: "2027-02-18",
    returnDate: null,
    passengers: 1,
    cabin: "эконом",
    maxStops: null,
    flexibleDays: null,
    baggage: { included: false, minimumWeightKg: null },
    budget: null,
    currency: "EUR",
    priorities: { price: false, shorterDuration: false, direct: false },
    preferredAirline: null
  };
}

function validFlight() {
  return {
    id: "flight-1",
    airline: "Example Air",
    origin: "BER",
    destination: "LIS",
    departureAt: "2027-02-18T08:30:00+01:00",
    arrivalAt: "2027-02-18T11:30:00Z",
    stops: 0,
    durationMinutes: 180,
    price: 120.5,
    currency: "EUR",
    bookingUrl: "https://airline.example/flight/1"
  };
}

function postJson(port, path, body) {
  return new Promise((resolve, reject) => {
    const request = http.request({
      host: "127.0.0.1",
      port,
      path,
      method: "POST",
      headers: { "Content-Type": "application/json" }
    }, (response) => {
      let text = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => { text += chunk; });
      response.on("end", () => resolve({ status: response.statusCode, body: JSON.parse(text) }));
    });
    request.on("error", reject);
    request.end(JSON.stringify(body));
  });
}

test("validates trip dates and returns normalized safe offer links", () => {
  const criteria = validCriteria();
  assert.deepEqual(validateCriteria(criteria), criteria);
  assert.throws(() => validateCriteria({ ...criteria, origin: "Berlin", destination: "Berlin" }), /должны различаться/);
  assert.throws(() => validateCriteria({
    ...criteria,
    tripType: "round-trip",
    returnDate: "2027-02-17"
  }), /не раньше даты вылета/);

  const normalized = normalizeFlight(validFlight(), "one-way");
  assert.equal(normalized.currency, "EUR");
  assert.equal(normalized.bookingUrl, "https://airline.example/flight/1");
  assert.throws(() => normalizeFlight({ ...validFlight(), bookingUrl: "javascript:alert(1)" }, "one-way"), /HTTPS/);
});

test("forwards valid search criteria and keeps the API key on the server", async (t) => {
  const previousUrl = process.env.FLIGHTS_API_URL;
  const previousKey = process.env.FLIGHTS_API_KEY;
  const originalFetch = global.fetch;
  process.env.FLIGHTS_API_URL = "";
  process.env.FLIGHTS_API_KEY = "server-only-test-key";
  let upstreamRequest;
  global.fetch = async (url, options) => {
    upstreamRequest = { url: String(url), options };
    return new Response(JSON.stringify({ flights: [validFlight()] }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    global.fetch = originalFetch;
    if (previousUrl === undefined) delete process.env.FLIGHTS_API_URL;
    else process.env.FLIGHTS_API_URL = previousUrl;
    if (previousKey === undefined) delete process.env.FLIGHTS_API_KEY;
    else process.env.FLIGHTS_API_KEY = previousKey;
  });

  const missingConfig = await postJson(server.address().port, "/api/flights/search", validCriteria());
  assert.equal(missingConfig.status, 503);
  assert.match(missingConfig.body.error, /не настроен/);

  process.env.FLIGHTS_API_URL = "https://search.example.test/flights";
  const result = await postJson(server.address().port, "/api/flights/search", validCriteria());
  assert.equal(result.status, 200);
  assert.equal(result.body.flights.length, 1);
  assert.equal(upstreamRequest.url, "https://search.example.test/flights");
  assert.equal(upstreamRequest.options.headers.Authorization, "Bearer server-only-test-key");
  assert.deepEqual(JSON.parse(upstreamRequest.options.body), validCriteria());
});
