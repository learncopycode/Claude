# Concord & Iron

A 3D game that mixes a Harvest Moon-style farm with Clash of Clans-style battles. It follows two countries that each reward the opposite of what they preach. The game teaches its rules through play: icons, short hints and rewards that pop up, not text screens.

Open `index.html` in a browser. Three.js loads from a CDN.

## The two countries

| | Elyra | Drakmor |
|---|---|---|
| Says | "We want peace." | "We want war." |
| A beaten enemy's fate is chosen by | The winner (Kill/Enslave buttons appear over the enemy's head) | The loser (they choose; death is seppuku) |
| ★ Rank comes from | Kills | Chains |
| ⚡ Power comes from | Chains | Kills |
| Climbing makes you | Crueller (the conviction meter slides toward the skull) | Gentler (it slides toward the heart) |
| Elites rise by | Killing the sitting Elite in a duel | Council vote |

## Village (Harvest Moon side)

- Walk around with WASD, or tap the ground to walk there.
- **Days and seasons:** a day/night clock runs, and seasons tint the land. The bed button sleeps until morning.
- **Slaves:** tap one to set their job (farm, cattle, market, rest) and whether they go to battle. The hearts show their loyalty.
- **Followers:** tap one to see their kills, chains and level, mark them to march, or train them.
- **Buildings:**
  - Barracks: hire new followers.
  - Campfire: hold a feast for loyalty.
  - Hall: rise to Elite, and once you're an Elite, call wars.
  - Gate: the road to battle.
- **Trade scale:** a balance at the top tips each day. When it tips too far, war is declared.

## Battle (Clash side)

- **Deploying:** tap a card in the tray, then tap the green zone to deploy that unit. Tap FIGHT to start. Followers with a "!" on their card must march.
- **Duels:** fights are one-on-one inside a ring on the ground. A winner finishes one opponent before taking the next, and unmatched enemies wait in formation.
- **At low health a unit kneels:**
  - If the choice is yours, Kill and Enslave buttons appear over their head (keys 1 and 2).
  - If the loser chooses, a "…" thinking bubble appears, then their choice. Death plays a seppuku animation; chains put a collar on them and they're led off on a leash.
- **Your own people:** found enslaved in the enemy army, they are freed automatically and join you.
- **Disloyal slaves** may turn on you when they face their homeland.
- **Leader moves:**
  - Attack (J / click).
  - Block (K / Shift / right click): a dome that shields nearby followers.
  - Convert (E): forces a weakened enemy to kneel.
  - Covert (R): vanish and strike from behind for triple damage.
  - Dodge (Space).
  - Powers War Cry, Shockwave, Aegis Leap and Iron Hide unlock with ⚡.
- **Death resets:** anyone killed restarts at level zero. Enemies you kill return later, reborn, with a grudge.

## Next ideas

- Multiplayer, where every character is a real person.
- Playing on as a slave after you're chained.
- Deeper elite politics.
- Sound.
