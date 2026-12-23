window.gagunChristmasTree.createPlayer = function createPlayer({ get, tr }) {
  const songs = [
    { title: "Silent Night", file: "silent-night.mp3", openingWeight: 10 },
    { title: "Last Christmas", file: "last-christmas.mp3", openingWeight: 45 },
    { title: "Jingle Bells", file: "jingle-bells.mp3", openingWeight: 45 },
  ];
  const audio = get("carol");
  const button = get("music");

  // Weight only the opening song, then shuffle the rest once per visit.
  const totalWeight = songs.reduce((sum, song) => sum + song.openingWeight, 0);
  let roll = Math.random() * totalWeight;
  const first = songs.findIndex(song => {
    roll -= song.openingWeight;
    return roll < 0;
  });
  [songs[0], songs[first]] = [songs[first], songs[0]];
  for (let i = 1; i < songs.length - 1; i++) {
    const j = i + Math.floor(Math.random() * (songs.length - i));
    [songs[i], songs[j]] = [songs[j], songs[i]];
  }
  let index = 0;
  let startOnGesture = false;

  function update() {
    const song = songs[index];
    const playing = !audio.paused;
    const label = tr(playing ? "pause" : "play", { song: song.title });
    button.title = label;
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(playing));
    button.querySelector("span").textContent = song.title;
  }

  function loadSong() {
    audio.src = "assets/christmas-tree/" + songs[index].file;
    update();
  }

  async function play() {
    try {
      await audio.play();
      startOnGesture = false;
    } catch (error) {
      if (error.name === "AbortError" || error.name === "NotAllowedError") return;
      button.title = tr("playFailed", { song: songs[index].title });
      button.setAttribute("aria-label", button.title);
    }
  }

  function autoplay(enabled) {
    startOnGesture = enabled;
    if (enabled) play();
    else audio.pause();
  }

  function gesture() {
    if (startOnGesture && audio.paused) play();
  }

  audio.volume = 0.34;
  audio.onplay = audio.onpause = update;
  audio.onended = () => {
    index = (index + 1) % songs.length;
    loadSong();
    play();
  };
  button.onclick = () => {
    startOnGesture = false;
    if (audio.paused) play();
    else audio.pause();
  };
  get("canvas").addEventListener("pointerup", gesture);
  get("canvas").addEventListener("click", gesture);
  loadSong();

  function dispose() {
    audio.onplay = audio.onpause = audio.onended = null;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }

  return { autoplay, dispose };
};
