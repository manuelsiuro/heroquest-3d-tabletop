# The four other lands: design record

Harrow Vale has its own file (`story.md`). This one is for the four lands that came after it: their stories, whole and with the
truth in them, their rules, and why things are as they are. How a land is built, and how to add one, is in the README (The five lands).
The texts are the last word on names (`src/i18n/regions/<id>.<en|fr>.ts`).

## Decisions

1. **A land is a campaign.** A company belongs to one land and never leaves it, but for the next Reckoning, which may go to any. None written in a save
   means Harrow Vale, so older saves read as before. Six slots, so that every land can have its company.
2. **Harrow Vale does not change** for the others' sake: same boards, same dice (`npm run rules:hash`), same map and saves.
3. **Ids are unique across the lands**, so all of them fit in plain tables and the land is known from the id. Chapters have
   plain ids, side quests and villages `<land>.<quest>`.
4. **One travel rule a land**, made of numbers and shown in the price of a road before setting out. It costs time or food, never a fight that was not announced.
5. **The same measure for each**: 8 chapters (levels 0, 1, 2, 3, 4, 5, 7, 8), 4 side quests, 2 villages, 21 places of which 3 secret, 8 people, 14 to 16 meetings,
   3 or 4 works, 3 relics, a last choice of three ways, none of them the right one.
6. **The chapters' boards are what the story needs**: under the open sky, or in one of the settings under ground.
7. **The difficulty** is Harrow Vale's: the test bot should win 90% and more of each chapter, 60 to 80% of the last, 85 to 100% of side quests and ambushes.
8. **The other lands' relics are never drawn**: each lies in its own quest, so no land gives away another's.
9. **The maps are recipes**, drawn by one set of modules, so that light, clouds and speed are the same work for all.

## The Wrack Coast (`coast`): *The Bell Below*

Pearl mornings and grey water, an old port under the sea, wrecks, seven lighthouses. Villages: Saltmere, Gullrest. Ground: `shore`, `skerries`.
**The tide**: a causeway is dry in the morning and at dusk only; at another hour one waits. Skerries are reached by boat.

The lights go out one by one, and a bell rings under the water. For three generations Saltmere lit false lamps and lived off the wrecks. Abel Thole, the
harbourmaster, put the true lights out himself, so that the sea would cover the hulls before the king's assessor counted them. He
held the false lamp the night the *Patience* was lost, and pulled one child out: Minnow, the captain's own. Captain Morrow Fairlead rings for every
sailor whose name nobody has said. Nobody in Saltmere lies; they stop talking a little too soon.

Chapters: Lampfall (`lampfall`), The Rope Works (`ropewalk`), The Wreckers' Cove (`wreckers`), The Drowned Service (`saltchapel`), The Customs House
(`brinehall`), The Prison Hulk (`hulk`), The Way Between the Hulls (`kelpdeep`), The Patience (`fathom`).
**Last choice** (`bell`): *told* (brought home, and the names read), *silenced* (filled with wax and sunk; the harbour stays, and its secret), *given* (to the drowned, and the harbour with it).

## The Amber Waste (`dunes`): *The Longest Noon*

Gold and rust, red canyons, half buried giants, a second small white sun over the mirrors. Villages: Sunfold, Lanternhalt. Ground: `dunes`, `canyon`.
**The heat**: a road set out on at noon costs a meal more; the nights are cool and safer than elsewhere.

Every day the noon lasts a little longer, the wells sink, and the water is sold by the cup, from a measure with a false bottom. Thirty years ago the glassmakers of
Dial raised a field of mirrors for one more hour of harvest light. Evander Quarrel, Regent of Dial, never lowered them: his daughter Ione, eleven years
old, died nine years ago, and in the borrowed light she still walks. Those who sell the water know it, and pay him in mirrors.

Chapters: The Dry Well (`drywell`), The Bone Market (`bonemarket`), The Glass Kilns (`glasskiln`), The Sand Gate (`sandgate`), The Mirror Field
(`mirrorfield`), The Still Tomb (`stilltomb`), The Court of the Dial (`dialcourt`), The Noon Throne (`noonthrone`).
**Last choice** (`noon`): *broken* (night comes back, and she goes), *veiled* (half the mirrors: a dusk each day in which he may see her), *turned* (the
light sent down the wells: water for everybody, and she stays down there where he cannot follow).

## The White Marches (`rime`): *The Winter That Was Kept*

White, slate and blue: a frozen fjord, blue crevasses, black pines, northern lights. Villages: Hearthhold, Farcamp. Ground: `tundra`, `glacier`.
**The cold**: a night in the open costs a meal more, and on days of snow each road over the ice takes a watch more. (It is the one place where the weather changes a rule.)

Eleven years of winter, and the songs say that the jarl stole the spring. In truth four hundred with the sweating sickness were laid on the ice, and Jarl Ysolt shut the thaw
in a casket so that they, her children among them, should sleep. The gate is barred from the villagers' own side: they know who lies there. A physician's
answer, that the sickness passes in a summer, was handed to her housecarl Maud Brack and never reached her. The white stag that leads hunters astray leads them away from the graves.

Chapters: The Snow Gate (`snowgate`), The Still Mill (`stillmill`), One Night at the Pass (`wolfpass`), The Ice Nave (`icenave`), Those Who Sleep
(`sleepers`), The Skywatch (`skywatch`), The Frozen Fleet (`frozenfleet`), The Winter Keep (`winterkeep`).
**Last choice** (`winter`): *opened* (spring, and all four hundred wake at once, sick, with beds for some), *kept* (they sleep on, and the living look for
another country), *shared* (a little every year, ten people to nurse; the last of them wakes in forty).

## The Greendeep (`deep`): *What the Trees Keep*

Trees as large as towers, half in still water, stepped ruins under moss, fungi that glow at night. Villages: Rootfast, Highbough. Ground: `greendeep`, `mire`.
**The glow**: a fungus path can be followed at dusk and by night only, and the nights are more dangerous than elsewhere.

People have begun to forget: a word, a road, a daughter. Each great tree stands on a grave of an older people and keeps what those near it remember; each heartwood felled,
eleven so far, takes somebody's memory along. Garrow Kerf, the sawyer, has had the days in his cutting book since the third. Marn Tully felled the tree over his
wife Ellin on purpose, to forget her, and lost their boy Corrie too. Osmerelda, last gardener of the older people, planted herself so that nothing should be lost, and calls in what
was cut. Liss Underbough is the childhood she put away.

Chapters: The Saw Pits (`sawpit`), The Drowned Steps (`drownedsteps`), The Weeping Wood (`weepingwood`), The Spore Hall (`sporehall`), The Idol Way
(`idolway`), The Seed Vault (`seedvault`), The Last Heartwood (`heartwood`), The Root Throne (`rootthrone`).
**Last choice** (`grove`): *forgotten* (nobody loses anything more, nor gets anything back, and the old people are gone), *grafted* (Quince Medlar takes her place,
and slowly loses what is his), *written* (all of it set down on paper, which takes years).

## Style

The writing of Harrow Vale is the measure: short plain sentences, dry humour, people with a trade and something to hide;
no chosen ones, no prophecies, no villain without a reason. The company learns the truth by noticing. All of it original: no name, place, plot or line
from another game, book or film, and no real people's culture as costume. French is written, not translated word for word.
