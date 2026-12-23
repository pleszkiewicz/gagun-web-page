const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("the static route generator discovers the Christmas tree in Seasonal", () => {
  const context = vm.createContext({ window: {} });
  const index = read("index.html");
  for (const [, file] of index.matchAll(/<script\b[^>]*\bsrc="(pages\/[^"\s?]+\.js)(?:\?[^"\s]*)?"/g)) {
    vm.runInContext(read(file), context, { filename: file });
  }
  vm.runInContext(read("locales/en.js"), context);
  const page = context.window.gagunPageModules.find(page => page.id === "christmas-tree");
  assert.equal(page.sectionId, "seasonal");
  assert.equal(context.window.gagunLocales.en.navigation.sections[page.sectionId], "Seasonal");
  const label = page.navKey.split(".").reduce((o, key) => o[key], context.window.gagunLocales.en);
  assert.equal(label, "Christmas Tree");
});

function makeCard(query) {
  const window = { gagunChristmasTree: {}, addEventListener() {} };
  const location = new URL("https://example.com/christmas-tree/?" + query);
  const document = { addEventListener() {}, fonts: { ready: Promise.resolve() } };
  const elements = {};
  const get = id => elements[id] ??= {
    style: {}, contains: () => false, addEventListener() {},
    setAttribute() {}, removeAttribute() {}, toggleAttribute() {},
  };
  const page = { style: { setProperty() {}, removeProperty() {} }, classList: { toggle() {} } };
  vm.runInNewContext(read("assets/christmas-tree/card.js"), {
    window, document, location, URL, URLSearchParams,
    matchMedia: () => ({ matches: false }),
    getComputedStyle: () => ({ fontSize: "32px" }),
    ResizeObserver: class { observe() {} },
  });
  const { initial } = window.gagunChristmasTree.createCard({
    page, get, tr: key => key, player: { autoplay() {} }, signal: new AbortController().signal,
  });
  return { initial, elements, api: window.Choinka3D };
}

test("only message sets the greeting in the URL, preview and shared links", () => {
  const { initial, elements, api } = makeCard("wishes=Old&message=Wesołych+Świąt!%0ADla+Ani&snow=0");
  assert.equal(initial.message, "Wesołych Świąt!\nDla Ani");
  assert.equal(elements.wishes.textContent, initial.message);
  assert.equal(elements.panel.inert, true);
  api.configure({ message: "A & B" });
  api.configure({ wishes: "Ignored" });
  assert.equal(elements.wishes.textContent, "A & B");
  const params = new URL(api.url({ wishes: "Ignored" })).searchParams;
  assert.equal(params.get("message"), "A & B");
  assert.equal(params.get("snow"), "0");
  assert.equal(params.has("wishes"), false);
  assert.equal(makeCard("wishes=Old").elements.greeting.hidden, true);
});

test("flakes fall at real time while the ground accumulates one third of each deposit", () => {
  const context = vm.createContext({ window: { gagunChristmasTree: {} }, AbortController });
  for (const name of ["three.bundle", "generator", "snow"]) {
    vm.runInContext(read(`assets/christmas-tree/${name}.js`), context);
  }
  const { THREE, createSnow } = context.window.gagunChristmasTree;
  const snow = createSnow(THREE, new THREE.Scene(), { value: 1 }, context.gagunTreeGenerator.randomStream(863428));
  const coverage = snow.shared.packMap.value.image.data;
  snow.tick(0.125);
  // The original first landings for this seed peak at 96 out of 255.
  assert.equal(Math.max(...coverage), 96 / 3);
  const firstFrame = coverage.slice();
  for (let i = 1; i < 24; i++) snow.tick(0.125);
  assert.equal(snow.shared.seconds.value, 3);
  assert.ok(coverage.some((value, i) => value > firstFrame[i]));
  snow.clear();
  assert.equal(snow.shared.seconds.value, 0);
  assert.ok(coverage.every(value => value === 0));
  snow.tick(0.125);
  assert.deepEqual(coverage, firstFrame);
});

function makePlayer(random) {
  const label = {};
  const canvas = new EventTarget();
  const carol = {
    paused: true,
    async play() { this.paused = false; this.onplay(); },
    pause() { this.paused = true; this.onpause?.(); },
    removeAttribute(key) { delete this[key]; },
    load() {},
  };
  const music = { setAttribute() {}, querySelector: () => label };
  const window = { gagunChristmasTree: {} };
  vm.runInNewContext(read("assets/christmas-tree/player.js"), { window, Math: { random, floor: Math.floor } });
  const player = window.gagunChristmasTree.createPlayer({
    get: key => ({ carol, music, canvas })[key],
    tr: key => key,
  });
  return { player, carol, music, label, canvas };
}

test("Jingle Bells and Last Christmas each open 45% of visits, Silent Night 10%", () => {
  const counts = {};
  for (let i = 0; i < 100; i++) {
    const { label } = makePlayer(() => (i + 0.5) / 100);
    const title = label.textContent;
    counts[title] = (counts[title] ?? 0) + 1;
  }
  assert.deepEqual(counts, { "Jingle Bells": 45, "Last Christmas": 45, "Silent Night": 10 });
});

test("each visit shuffles the three MP3s once and automatically loops that order", () => {
  const songs = ["Jingle Bells", "Last Christmas", "Silent Night"];
  const orders = new Set();
  for (const first of [0, 0.5, 0.999]) {
    for (const second of [0, 0.999]) {
      const rolls = [first, second];
      const { carol, label } = makePlayer(() => {
        assert.ok(rolls.length, "the playlist must not reshuffle during playback");
        return rolls.shift();
      });
      assert.equal(rolls.length, 0);
      const titles = [];
      for (let slot = 0; slot < 2 * songs.length; slot++) {
        const title = label.textContent;
        titles.push(title);
        assert.equal(carol.src, "assets/christmas-tree/" + title.toLowerCase().replaceAll(" ", "-") + ".mp3");
        assert.ok(fs.statSync(path.join(root, carol.src)).size > 0);
        carol.onended();
        assert.equal(carol.paused, false);
      }
      const order = titles.slice(0, songs.length);
      assert.deepEqual(order.toSorted(), songs);
      assert.deepEqual(titles.slice(songs.length), order);
      orders.add(order.join(","));
    }
  }
  assert.equal(orders.size, 6);
});

test("blocked autoplay retries on the tree, while music=0 and manual pause stay quiet", async () => {
  const { player, carol, canvas, music } = makePlayer(() => 0);
  const play = carol.play;
  carol.play = async () => { throw Object.assign(new Error(), { name: "NotAllowedError" }); };
  player.autoplay(true);
  await Promise.resolve();
  carol.play = play;
  canvas.dispatchEvent(new Event("pointerup"));
  assert.equal(carol.paused, false);
  music.onclick();
  canvas.dispatchEvent(new Event("click"));
  assert.equal(carol.paused, true);
  player.autoplay(false);
  canvas.dispatchEvent(new Event("pointerup"));
  assert.equal(carol.paused, true);
  music.onclick();
  assert.equal(carol.paused, false);
  player.dispose();
  assert.equal(carol.paused, true);
  assert.equal(carol.src, undefined);
});
