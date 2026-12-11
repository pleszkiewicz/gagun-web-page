(function (root) {
  "use strict";
  const list = Object.freeze([
    { id: "family-story", key: "familyStory" },
    { id: "parents-apart", key: "parentsApart" },
    { id: "grown-family", key: "grownFamily" },
    { id: "classroom", key: "classroom" },
    { id: "project-team", key: "projectTeam" },
    { id: "repulsion-demo", key: "repulsionDemo" },
  ]);
  const person = (id, name, role, x, y, appearsAt = 0, group = "") => ({ id, name, role, x, y, appearsAt, group });
  const point = (time, strength, distance) => ({ time, strength, distance });
  const bond = (id, source, target, strength, distance, keyframes = [], startsAt = 0) => ({
    id, source, target, strength, distance, startsAt, animation: { enabled: keyframes.length > 0, keyframes },
  });
  const story = (title, duration, people, relations, events = [], unit = "years") => ({ version: 3, title, timeline: { duration, unit }, people, relations,
    events: events.map(([time, label], index) => ({ id: `chapter-${index}`, time, label })) });

  function familyStory() {
    const people = [person("adult-a", "Parent A", "parent", 450, 280), person("adult-b", "Parent B", "parent", 560, 280)];
    const relations = [bond("couple", "adult-a", "adult-b", 98, 110)];
    const arrivals = [2, 5, 8], partnerArrivals = [22, 26, 30];
    const childPositions = [[440, 400], [560, 410], [500, 490]];
    const partnerPositions = [[160, 440], [540, 700], [920, 420]];
    arrivals.forEach((arrival, index) => {
      const id = `young-${index + 1}`, partner = `partner-${index + 1}`;
      people.push(person(id, `Child ${index + 1}`, "child", ...childPositions[index], arrival));
      people.push(person(partner, `Partner ${index + 1}`, "partner", ...partnerPositions[index], partnerArrivals[index]));
      for (const parent of ["adult-a", "adult-b"]) relations.push(bond(`${parent}-${id}`, parent, id, 92, 110, [
        point(0, 92, 110), point(arrival + 6, 90, 130), point(arrival + 16, 84, 195), point(arrival + 22, 78, 260), point(36, 78, 275),
      ], arrival));
      relations.push(bond(`partnership-${index + 1}`, id, partner, 30, 170, [
        point(0, 30, 170), point(partnerArrivals[index], 30, 170), point(partnerArrivals[index] + 3, 97, 110), point(36, 97, 110),
      ], partnerArrivals[index]));
      for (let sibling = 0; sibling < index; sibling++) relations.push(bond(`sibling-${sibling + 1}-${index + 1}`, `young-${sibling + 1}`, id, 72, 140, [
        point(0, 72, 140), point(16, 72, 145), point(28, 67, 230), point(36, 65, 280),
      ], arrival));
    });
    return story("Family 2 + 3 · a fictional history", 36, people, relations, [
      [0, "A couple"], [8, "A family of five"], [16, "Growing independence"], [22, "New partnerships"], [36, "A wider family"],
    ]);
  }

  function parentsApart() {
    const people = [person("adult-a", "Parent A", "parent", 445, 260), person("adult-b", "Parent B", "parent", 555, 260),
      person("young-a", "Child A", "child", 440, 410), person("young-b", "Child B", "child", 560, 410)];
    const relations = [bond("parents", "adult-a", "adult-b", 96, 110, [
      point(0, 96, 110), point(2, 96, 110), point(6, 0, 260), point(9, -55, 400), point(12, -95, 560),
    ]), bond("siblings", "young-a", "young-b", 65, 125)];
    for (const [parent, child, strength] of [["adult-a", "young-a", 96], ["adult-b", "young-a", 76], ["adult-a", "young-b", 78], ["adult-b", "young-b", 94]]) {
      relations.push(bond(`${parent}-${child}`, parent, child, strength, 160));
    }
    return story("Family 2 + 2 · distant parents", 12, people, relations, [
      [0, "A strong bond between the parents"], [2, "The parents' bond weakens"], [6, "Zero direct force between the parents"],
      [9, "Growing repulsion · children keep their bonds"], [12, "Strong repulsion · different attachments"],
    ], "steps");
  }

  function grownFamily() {
    const people = [person("adult-a", "Parent A", "parent", 445, 200), person("adult-b", "Parent B", "parent", 555, 200)];
    const relations = [bond("couple", "adult-a", "adult-b", 96, 110)];
    const positions = [[200, 400], [500, 560], [800, 400]];
    positions.forEach(([x, y], i) => {
      const child = `adult-child-${i + 1}`, partner = `companion-${i + 1}`;
      people.push(person(child, `Adult child ${i + 1}`, "child", x, y, 0, `Home ${i + 1}`));
      people.push(person(partner, `Partner ${i + 1}`, "partner", x + 70, y + 85, 0, `Home ${i + 1}`));
      relations.push(bond(`home-${i + 1}`, child, partner, 96, 110));
      for (const parent of ["adult-a", "adult-b"]) relations.push(bond(`${parent}-${child}`, parent, child, 78, 300));
      for (let j = 0; j < i; j++) relations.push(bond(`siblings-${j}-${i}`, `adult-child-${j + 1}`, child, 58, 350));
    });
    return story("Adult children · connected households", 12, people, relations, [[0, "Close bonds, more room for each household"]], "steps");
  }

  function classroom() {
    const people = [], relations = [], groups = ["A", "B", "C", "D"], centers = [[260, 180], [740, 180], [260, 550], [740, 550]];
    groups.forEach((group, groupIndex) => {
      const [x, y] = centers[groupIndex];
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3;
        people.push(person(`${group}${i + 1}`, `Student ${group}${i + 1}`, "student", x + Math.cos(angle) * 90, y + Math.sin(angle) * 90, 0, `Group ${group}`));
        relations.push(bond(`${group}-friend-${i}`, `${group}${i + 1}`, `${group}${(i + 1) % 6 + 1}`, 82, 100));
        if (i < 3) relations.push(bond(`${group}-cross-${i}`, `${group}${i + 1}`, `${group}${i + 4}`, 58, 160));
      }
    });
    relations.push(bond("bridge-ab", "A1", "B1", 30, 350), bond("bridge-bc", "B4", "C4", 24, 450), bond("bridge-cd", "C1", "D1", 32, 350));
    for (const [source, target] of [["A3", "C3"], ["B3", "D3"]]) relations.push(bond(`project-${source}`, source, target, 0, 330, [
      point(0, 0, 330), point(2, 0, 330), point(4, 76, 160), point(8, 76, 160), point(12, 18, 320),
    ]));
    return story("A fictional class · 24 students", 12, people, relations, [[0, "Friendship groups"], [2, "A project across groups"], [6, "New bridges"], [12, "After the project"]], "steps");
  }

  function projectTeam() {
    const people = [], relations = [];
    for (const [group, x] of [["A", 300], ["B", 700]]) for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2;
      people.push(person(`${group}${i + 1}`, `Member ${group}${i + 1}`, "colleague", x + Math.cos(angle) * 80, 320 + Math.sin(angle) * 80, 0, `Team ${group}`));
      relations.push(bond(`${group}-tie-${i}`, `${group}${i + 1}`, `${group}${(i + 1) % 4 + 1}`, 85, 115));
    }
    for (let i = 0; i < 2; i++) {
      const id = `new-${i + 1}`, arrival = 2 + i * 2;
      people.push(person(id, `New member ${i + 1}`, "colleague", 490, 170 + i * 350, arrival, "Newcomers"));
      for (const target of [`A${i + 1}`, `B${i + 1}`]) relations.push(bond(`${id}-${target}`, id, target, 20, 300, [point(0, 20, 300), point(8, 78, 165), point(12, 82, 150)], arrival));
    }
    relations.push(bond("shared-work", "A3", "B3", 15, 400, [point(0, 15, 400), point(5, 40, 260), point(12, 80, 190)]));
    return story("A fictional team · working together", 12, people, relations, [[0, "Two existing teams"], [2, "New members join"], [6, "Working across teams"], [12, "A connected team"]], "steps");
  }
  function repulsionDemo() {
    const people = [person("person-a", "Person A", "friend", 375, 345), person("person-b", "Person B", "friend", 625, 345),
      person("friend-c", "Friend C", "friend", 500, 260), person("friend-d", "Friend D", "friend", 500, 430)];
    const repulsion = bond("repulsion-ab", "person-a", "person-b", 0, 300, [
      point(0, 0, 300), point(2, 0, 300), point(5, -90, 300), point(8, -90, 520),
      point(10, -90, 520), point(13, -25, 520), point(16, -25, 220), point(18, 0, 220),
    ]);
    const relations = [repulsion, bond("shared-friends", "friend-c", "friend-d", 85, 170)];
    for (const source of ["person-a", "person-b"]) for (const target of ["friend-c", "friend-d"]) relations.push(bond(`${source}-${target}`, source, target, 80, 150));
    return story("Repulsion · growing apart and reconnecting", 18, people, relations, [
      [0, "Repulsion off · shared friendships"], [2, "Repulsion starts growing"], [5, "Stronger repulsion · same range"],
      [8, "Wider repulsion range"], [10, "Repulsion starts weakening"], [13, "Weaker repulsion · same range"],
      [16, "Outside the smaller range"], [18, "Repulsion off · friendships pull together"],
    ], "steps");
  }

  function create(id = "family-story") {
    switch (id) {
      case "family-story": return familyStory();
      case "parents-apart": return parentsApart();
      case "grown-family": return grownFamily();
      case "classroom": return classroom();
      case "project-team": return projectTeam();
      case "repulsion-demo": return repulsionDemo();
      default: throw new Error("Unknown fictional scenario");
    }
  }
  const api = Object.freeze({ list, create });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.gagunRelationshipScenarios = api;
}(typeof window !== "undefined" ? window : null));
