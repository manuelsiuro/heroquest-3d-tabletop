# The five lands: assessment and plan

Harrow Vale was the only open-air world. This file is the plan for four more, each a campaign of its own.

## What the assessment found

| Already data, ready for more | Wired to one world, to be opened up |
| --- | --- |
| places, roads, deeds, beds, works | `PLACES`, `TRACKS`, `VALE.start`, facts named in `ambushChance` (engine/vale.ts) |
| talks, errands, meetings, echoes, logbook | `QUESTS` read as "the campaign's chapters" in some 40 places |
| ambush boards made from an id | `parseWorldId` knows `vale.` only; three lands |
| open-air boards (`OPEN_AIR` settings) | the last chapter is `'throne'`, the last choice the king's ledger |
| the map's light, clouds, company, fires | `land.ts`, `things.ts`, `life.ts`: Harrow Vale's river, peaks and city |

## Decisions

1. **A region is a campaign.** `Campaign.region` (none: `vale`, so every old save reads as before). A slot holds one
   campaign in one land. *New campaign* asks which land; a company whose story is ended may set out again for any land
   (the next Reckoning). Six slots instead of three.
2. **Nothing changes in Harrow Vale**: same boards, same dice (`npm run rules:hash`), same map, same texts, same saves.
3. **Ids are unique across all lands** (places, folk, quests, chapters, meetings, works), so merged tables
   (`PLACES`, `TALKS`, ...) stay plain records, and the region is known from the place (`regionOf(place)`).
   Facts stay `won:<quest>` etc. Ids of places and quests are `[a-z]+`.
4. **Chapters** of a new land are open-air (or, where the story goes inside, vault) boards listed in the region's
   `chapters`, with plain ids like Harrow Vale's (`ashgate`); side quests and villages are `<region>.<quest>` boards at the
   company's level like `vale.wolves@3`. `chaptersOf(c)` replaces `QUESTS` wherever the campaign under way is meant.
5. Every land has **one travel rule of its own**, shown before setting out like all costs (`RegionRules`, `Track.open`).
6. Texts live in `src/i18n/regions/<region>.<en|fr>.ts`, merged into the catalogues.
7. Each land: 8 chapters, 4 side quests, 2 villages, 3 or 4 minor places, 3 secret ones, 8 people, 10 or more
   meetings, 3 works, 4 or more echoes, an opening of 3 pages, a last choice of 3 ways, an epilogue of 7 or more cards. EN and FR.

## Files and owners

| What | Where |
| --- | --- |
| Contract | `src/content/world/region.ts` (types), `src/content/world/regions/<id>/ids.ts` (ids) |
| A land's content | `src/content/world/regions/<id>/{places,quests,chapters,talks,meetings,echoes,log,ending,index}.ts` |
| Its texts | `src/i18n/regions/<id>.en.ts`, `<id>.fr.ts` |
| Its map | `src/render/vale/lands/<id>.ts` |
| Its two kinds of ground | settings (`Biome`), `render/biomes.ts`, `render/scene/`, ambush ground and foes in `content/world/wild*.ts` |

## The Wrack Coast (`coast`) — *The Bell Below*

**Look.** A torn grey-green coast: land to the west and north, the open sea south and east with islands, sandbars, sea
stacks, wrecks; pale sand, thrift and marram, white surf, lighthouses. Lands: `shore` (sand, dunes, tide pools, hulls) and
`skerries` (black rock, surf, weed, planks). **Rule: the tide.** Causeways (`open: [0, 2]`) are bare at morning and dusk only;
a company that comes at another hour waits for the ebb, and is told so.

**Story.** Saltmere's seven lights have gone out one by one, and each night the sea comes further up and gives back less.
Everybody says the drowned are angry. They are: for three generations the town lit false lamps and lived off the wrecks.
The harbourmaster put the true lights out himself, so that the water would cover the hulls before the king's assessor
counted them. Captain Morrow Fairlead, whose fleet was the last and largest, rings the sunken bell for every sailor whose name
nobody has said. The people do not lie to the company; they let it notice. **Last choice** (`bell`): *told* (the names are
read out and the lights relit, and the town must live with it), *silenced* (the bell is broken, the secret kept), *given* (the
town is left to the sea, and its people go inland).

Chapters: `lampfall` the first dead lighthouse · `ropewalk` the burned rope works · `wreckers` the cove of false lamps ·
`saltchapel` the chapel the tide rings · `brinehall` the drowned customs house · `hulk` a prison ship aground ·
`kelpdeep` the sea floor bared at the lowest ebb · `fathom` Fairlead's flagship in the eye of the whirlpool.

## The Amber Waste (`dunes`) — *The Longest Noon*

**Look.** Gold and rust: long dunes, red canyon walls, salt flats, half buried colossi, green dots of oases, a second small
white sun low over the eastern mirrors. Lands: `dunes` (sand, bones, broken columns) and `canyon` (red rock, ledges,
dry riverbeds). **Rule: the heat.** A road walked at noon costs one more meal (water); the nights are cool and safer than
anywhere else.

**Story.** Every day in Sunfold the noon lasts a little longer. The wells sink, and the caravan houses sell water by the cup.
Long ago the glassmakers of Dial raised a field of mirrors to give the city one more hour of harvest light. The Regent
of Dial never lowered them: his daughter died at dusk, and in that borrowed light she still walks. The guild that sells
the water has known for years, and pays him in mirrors. **Last choice** (`noon`): *broken* (night comes back, and she goes),
*veiled* (half the mirrors: a dusk every day, in which he may see her), *turned* (the light sent down into the dead wells, where
it raises water and leaves her there alone).

Chapters: `drywell` · `bonemarket` · `glasskiln` · `sandgate` · `mirrorfield` · `stilltomb` · `dialcourt` · `noonthrone`.

## The White Marches (`rime`) — *The Winter That Was Kept*

**Look.** White, slate and blue: a frozen fjord, glaciers with blue crevasses, black pines, steaming springs, northern lights
at night. Lands: `tundra` (snow, wind-bent pines, stones) and `glacier` (blue ice, crevasses, frozen things).
**Rule: the cold.** Camping in the open costs one more meal (firewood and fat); on days of snow every road of the
heights takes a watch more.

**Story.** It has been winter in the Marches for eleven years. The hearths of Hearthhold are down to the furniture. The songs
say the spring was stolen. It was locked away: under the ice lie the four hundred of the sweating plague, and the
jarl Ysolt shut the thaw in a casket so that they, her own children among them, should sleep and not rot, nor bring it back. She
has sat beside it since, unthawed, waiting for a cure nobody is looking for any more. The white stag that leads hunters
astray is only leading them away from the graves. **Last choice** (`winter`): *opened* (spring, and the dead are buried), *kept* (the
people go south and leave her the snow), *shared* (a short summer each year, and a watch kept over the ice).

Chapters: `snowgate` · `stillmill` · `wolfpass` · `icenave` · `sleepers` · `skywatch` · `frozenfleet` · `winterkeep`.

## The Greendeep (`deep`) — *What the Trees Keep*

**Look.** A forest of trees as large as towers, half in still green water: roots like bridges, stepped ruins under moss,
giant ferns, fungi that glow blue and amber at night, moths, falls of water. Lands: `greendeep` (roots, ferns, stepped stone) and
`mire` (black water, lily pads, glowing fungi). **Rule: the glow.** The fungus paths (`open: [2, 3]`) can only be followed
at dusk and by night, when they shine; at another hour one waits. Nights are more dangerous here than elsewhere.

**Story.** In Rootfast people have begun to forget: a word, a road, a daughter. The sawyers cut heartwood, which sells well
because whoever sleeps beside it dreams true. It should: the trees grow on the graves of an older people and keep what those
buried there remembered, and the living who are near. Each heartwood tree that falls takes someone's memory along.
Osmerelda, the last gardener of that people, planted herself so that nothing should be lost, and now she is calling in what
was cut. **Last choice** (`grove`): *forgotten* (she is let go, and all she kept: the living are whole again, the old people
gone for good), *grafted* (one of the villagers takes her place, willingly), *written* (the company carries what it can out in
words; much is lost, on both sides).

Chapters: `sawpit` · `drownedsteps` · `weepingwood` · `sporehall` · `idolway` · `seedvault` · `heartwood` · `rootthrone`.

## Style

The writing of Harrow Vale is the measure: short plain sentences, dry humour, people with a trade and something to hide;
no chosen ones, no prophecies, no villain without a reason. The company learns the truth by noticing. All of it original: no name, place, plot or line
from another game, book or film, and no real people's culture as costume. French is written, not translated word for word.

Difficulty: chapter orders 0, 1, 2, 3, 4, 5, 7, 8. The test bot should win 90% and more of each chapter (the last: 60 to 80%), with a hero down
now and then; side quests as in the vale (85 to 100%).
