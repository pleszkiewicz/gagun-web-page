# Relationship histories

`/relationship-simulator` shows editable, mutual connections as springs. All six built-in scenarios are fictional. Personal history files belong outside this repository.

## Fictional examples

- **Family 2 + 3:** the default 36-year history starts with a couple. Three children arrive in years 2, 5, and 8. Their partners join in years 22, 26, and 30. The couple's bond stays constant. Selected parent–child and sibling connections change as the children become independent, and new partnerships grow stronger.
- **Family 2 + 2:** the parents have a weak direct bond while both have strong connections to the children. Shared connections can keep the parents near each other despite their weak direct tie.
- **Adult children:** three adult children and their partners form households connected by enduring family bonds with larger preferred distances.
- **Classroom:** 24 students form four friendship groups. A project changes selected connections between groups while other friendships remain constant.
- **Project team:** two existing groups welcome two new members. Chosen connections strengthen during collaboration.
- **Repulsion:** four friends show Person A and Person B moving apart as their repulsion strengthens and then reaches farther. The strength later falls and the range contracts. Constant friendships with C and D pull the group closer again, making the reduction in repulsion visible. Milestones separate changes in strength from changes in range. By step 16 the pair is outside the smaller range; repulsion then exerts no force even though its configured strength is still positive.

Choosing or reloading an example replaces the current history. Export first to keep edits. Reloading or leaving the page also discards unsaved changes.

## Play and edit a history

**Play history** advances the selected scenario. Use the speed selector, time slider, or milestone buttons to move through it. Seeking restores the same positions and relationship values for that time, regardless of earlier seeking, playback speed, or dragging. The camera may adapt to the people currently present.

People have an arrival time, shown as **Joins at**. Future people remain in the editor but are hidden on the map. They exert no spring, repulsion, or collision force before arrival. A connection also has a start time and acts only once both people are present.

In **Connections**, choose **Constant** to keep a connection's strength and preferred distance unchanged. Choose **Changes in time** to edit a table of times, strengths, and distances. Save at least two unique change points. Points are sorted by time on save. Values interpolate linearly between points and hold after the last point. Before the first point they interpolate from the constant values at time zero. A point at zero overrides those initial values. Turning animation off keeps the saved points for later use.

**Edit story settings & milestones** changes the title, duration, and time unit, and adds or removes labelled milestones. Arrival milestones are derived from people, so changing an arrival time also updates the corresponding milestone. Shortening a history rejects edits that would leave people, connections, points, or milestones outside its duration.

Drag a person while paused to explore the forces at that moment. Release the person to let springs react, or pause free motion to hold the layout. Dragging pauses history playback. This exploration leaves the saved starting layout and history unchanged. Seek or return to the beginning to restore the recorded history.

Use the menus or select people and connections on the map. Enter selects a focused item. Hold an arrow key to move a focused person; releasing the key releases the person. Escape releases a grabbed person. Drag the background to pan, use the wheel or zoom controls to zoom, and fit the map to recenter it. A filter shows the selected person's connections without changing the forces in the full simulation.

## Forces

A **Bond** has strength from 0 to 100 and preferred distance from 70 to 600 map units. Stronger springs resist displacement more firmly. A strong bond can have a large preferred distance, allowing an adult child to remain closely connected while building a separate household.

**Repulsion** pushes two people apart only when their distance is smaller than the chosen range. It exerts no force at or beyond that range. Its strength and range can follow change points, just like a bond. This bounded force avoids the unbounded divergence that reversing the sign of a spring can produce.

**Neutral** records a known connection without social force. An absent pair is unspecified. Roles and group labels determine colors and never create connections or forces. Local collision separation only keeps visible nodes readable. The camera adds no centering force.

Spring stiffness is proportional to the square of effective strength. Individual strengths stay unchanged when more people or connections are added. Many weak ties can have a substantial combined influence. Read the connection as well as screen distance, since shared strong neighbors can bring a weakly connected pair close.

The model illustrates explicitly chosen assumptions. Years or steps do not encode measured psychological rules. Independence changes distance and strength only on the tracks configured for that story.

## Export and import

**Export history** downloads `relationship-history.json`. Version 2 saves the complete scenario: starting layout, arrivals, connection start times, constant settings, enabled and disabled change tracks, milestones, title, duration, and time unit. Temporary dragging, velocities, camera position, selection, and playback state are excluded.

Import validates the complete file before replacing the current history and starts playback at zero. An invalid file leaves the current history intact. Files are read locally in the browser. Version 1 network files migrate generically: people are present from zero, stable ties stay constant, and temporary ties become a start time followed by hold/fade change points. Re-export writes version 2.

A minimal fictional version 2 history:

```json
{
  "version": 2,
  "title": "Fictional friendship",
  "timeline": { "duration": 12, "unit": "years" },
  "people": [
    { "id": "a", "name": "Person A", "role": "other", "group": "", "x": 100, "y": 100, "appearsAt": 0 },
    { "id": "b", "name": "Person B", "role": "friend", "group": "", "x": 300, "y": 100, "appearsAt": 3 }
  ],
  "relations": [
    {
      "id": "friendship", "source": "a", "target": "b", "kind": "bond", "startsAt": 3,
      "strength": 40, "distance": 200,
      "animation": {
        "enabled": true,
        "keyframes": [
          { "time": 3, "strength": 40, "distance": 200 },
          { "time": 8, "strength": 90, "distance": 120 }
        ]
      }
    }
  ],
  "events": [{ "id": "meeting", "time": 3, "label": "A new friendship" }]
}
```

A neutral connection has only `id`, `source`, `target`, `kind: "neutral"`, and `startsAt`. A repulsive connection uses `kind: "repulsion"`; its distance fields mean range. Allowed time units are `years`, `seconds`, and `steps`. Roles are `parent`, `child`, `partner`, `grandparent`, `friend`, `student`, `colleague`, and `other`.

Limits are 1–100 people, 500 connections, 32 points per connection, 100 custom milestones, and 1,000,000 UTF-8 bytes per file. IDs have 1–64 ASCII letters, digits, underscores, or hyphens and begin with a letter or digit. Names have 1–48 characters; titles have 1–80; optional group labels have up to 24. Coordinates range from -10,000 to 10,000. Duration ranges from 1 to 86,400 units. All arrivals, starts, points, and milestones must fall within that duration. Connection pairs, person IDs, connection IDs, milestone IDs, and point times within each connection must be unique.

## Source and verification

- `assets/relationship/engine.js` owns validation, version migration, timeline interpolation, physics, repeatable replay, edits, and serialization. Replay stores deterministic intermediate states from the original layout. Dragging changes only a separate live state. Arrivals and connection starts split replay intervals so hidden participants do not act before their appearance. Physics uses damped, bounded integration and equal and opposite pair forces.
- `assets/relationship/scenarios.js` defines the six fictional examples without a DOM dependency.
- `assets/relationship/map.js` owns SVG rendering, labels, camera framing, selection, pointer and keyboard interaction, and its own cleanup.
- `pages/relationship-simulator.js` owns the editors, example picker, playback controls, and file operations. Leaving the route cancels animation, observers, event handlers, and download URLs. Hidden tabs freeze playback and discard elapsed wall time on return.

Run `node --test tests/relationship-simulator.test.cjs` for history, force, presence, replay, migration, editing, import/export, and validation checks. Run `node --test tests/*.test.cjs` and `python3 -B -m unittest discover -s tests -p 'test_*.py'` for the existing project checks.
