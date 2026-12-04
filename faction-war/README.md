# Concord and Iron

A 3D battle-and-society game with chunky toy-army characters, about two countries that each reward the opposite of what they preach.

Open `index.html` in a browser. The page loads Three.js from a CDN.

## The two countries

| | The Concord of Elyra | The Iron Hosts of Drakmor |
|---|---|---|
| Preaches | Peace | War |
| Who decides a beaten enemy's fate | The victor: kill or chain, no choice given | The loser: death or chains |
| Kills give | Rank (the road to leadership) | Powers |
| Chains (slaves) give | Powers | Rank (the road to leadership) |
| Climbing makes you | Crueller and more deceptive | Gentler and more consensus-minded |
| Elites rise by | Killing each other (ascension duel) | Council vote |

## What is in version 1

- **Battle (3D):** you lead followers and slaves.
  - The leader's four techniques are attack, block (a dome that shields nearby followers), convert and covert attack (vanish and strike from behind for triple damage).
  - Dodge roll, and four orders: charge, rally, flank, slaves first.
  - Powers unlock from your power points: War Cry, Shockwave, Aegis Leap, Iron Hide.
- **Kneeling:** anyone at low health kneels, and then their fate is decided by their side's creed.
  - The player decides for kneeling enemies.
  - AI followers and enemies decide too, following their own country's creed.
  - On the Drakmor side, killing someone without offering the choice is a dishonour.
  - Your own people found enslaved in the enemy ranks can be freed and become followers.
- **Death resets:** anyone killed starts over at level zero.
  - Enemies you kill can come back reborn and hold a grudge against you.
  - If you are killed, you start over at zero. If you are chained, your life as a captain ends.
- **Slaves:**
  - Each slave has a loyalty score and is assigned a job: farm, cattle, market or rest.
  - Slaves eat food.
  - Disloyal slaves run away, and in battle against their homeland they may turn on you.
- **Peacetime economy:**
  - Gold, food and a trade meter between the two countries. When trade tips too far, the losing side calls war.
  - A war cuts trade for two seasons.
  - Standing drops if you fall behind your society's expectations.
  - War is mandatory for people with many kills and chains.
- **Hidden conviction meter (mercy to cruelty):** your actions and your rank-ups move it, and it affects slave loyalty and whether enemies choose chains.
- **Elites:** Elyra settles the top rank by duel; Drakmor by council vote. Elites can call wars, and Elyra elites face assassination attempts.

## Roadmap ideas

- Multiplayer: every character is a real person who joins as a fresh commoner.
- Deeper elite politics: assassinations and lobbying.
- Playing on as a slave after you are chained.
- More powers, unit types and terrain.
