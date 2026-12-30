# New scenery for the vaults

388 entries: 256 new things and 132 variants of what the game has. All of it is built and in the game.

The quests of the five lands, the Deep Vaults and the level editor use it. Traps are `trap_<type>`
and tools `tool_<type>` in `src/content/scenery/`; the grounds are drawn in code (`src/render/models/terrainMore.ts`).

## Why rooms feel the same

Measured on 90 generated floors (sizes long and vast, 15 seeds, 3 floors each):

- A floor holds about 88 pieces of furniture of only 11 kinds. The most common one on a floor stands there 19 times on average.
- Pillars and braziers alone are a third of all furniture.
- One room in five has exactly the same set of furniture kinds as another room of its floor.
- 87% of the doors are the same plain wooden door.
- There are three traps, whatever the setting.
- Furniture follows the room's theme, never the setting: a library in a mine and one in a throne hall are furnished alike.

So the list gives each room theme its own stock, gives each setting things found nowhere else, and varies doors and traps.

## How to read it

- **Size**: tiles it fills. *floor* is walked over, *wall* hangs, *overhead* hangs from the ceiling, *door* stands in a doorway.
- **Where**: the room themes (crypt, hall, library, forge, flooded, shrine, cell, throne, corridor) or settings (gate, catacomb, mine, cavern, graveyard, sunken, ruin…) that use it.
- **Kind**: *variant of* something the game has; *light* and *moves* say what it does to the eye; **new rule** means it changes play and needs balancing. The rest is for the eye only: solid ones block a tile like today's furniture.

| Part | Entries |
|---|---|
| A. Crypts and burial rooms | 18 |
| B. Halls and quarters | 28 |
| C. Libraries, studies and laboratories | 22 |
| D. Forges and workshops | 18 |
| E. Flooded rooms and cisterns | 16 |
| F. Shrines and chapels | 18 |
| G. Cells, prisons and torture rooms | 18 |
| H. Throne halls and rich rooms | 18 |
| I. Mines | 14 |
| J. Caves | 16 |
| K. Churchyards | 11 |
| L. Drowned quarter | 8 |
| M. Ruined halls | 11 |
| N. Gatehouse and guard rooms | 7 |
| O. On the floor (walked over) | 45 |
| P. On the walls | 42 |
| Q. Hanging overhead | 12 |
| R. Doors | 24 |
| S. Traps | 20 |
| T. Things to use | 14 |
| U. Ground | 8 |
| **Total** | **388** |

## A. Crypts and burial rooms (18)

Today: one sarcophagus, for every tomb in the game.

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `plague_coffin` | Plague Coffin | 2 tiles | crypt | variant of sarcophagus | Tarred planks nailed shut, a red cross daubed on the lid and lime spilling from one split corner. |
| `open_sarcophagus` | Opened Sarcophagus | 2 tiles | crypt | variant of sarcophagus | The lid pushed aside and cracked on the floor; inside, rags and an empty hollow the shape of a man. |
| `knight_tomb` | Knight's Tomb | 2 tiles | crypt, throne | variant of sarcophagus | A stone knight lies on the lid, hands on a sword, a small hound at the feet, the nose worn smooth. |
| `twin_tomb` | Lovers' Tomb | 2×2 tiles | crypt | variant of sarcophagus | Two carved figures side by side with joined hands, dry flowers between them. |
| `child_coffin` | Small Coffin | 1 tile | crypt, graveyard | variant of sarcophagus | A short whitewashed coffin on two trestles with a wooden toy horse on its lid. |
| `stacked_coffins` | Stacked Coffins | 2 tiles | crypt, catacomb |  | Four plain coffins piled two by two and roped, the lowest bowed under the weight. |
| `standing_coffin` | Leaning Coffin | 1 tile | crypt |  | An upright coffin propped on the wall, its door ajar on darkness. |
| `bone_shelf` | Bone Shelves | 2 tiles | crypt, catacomb |  | A rack of long bones sorted by length, a row of skulls along the top. |
| `skull_pillar` | Skull Pillar | 1 tile | crypt, catacomb | variant of pillar | A pillar faced with skulls set in mortar, some with candle stubs in their mouths. |
| `embalming_table` | Embalmer's Slab | 2 tiles | crypt |  | A grooved stone slab with a drain, hooked tools and four stoppered jars. |
| `urn_shelf` | Urn Niche Rack | 2 tiles | crypt |  | Three stone shelves of ash urns, each with a painted name band; two have fallen. |
| `mummy_niche` | Wrapped Dead | 1 tile | crypt, catacomb |  | A wrapped body standing in a carved recess, arms crossed, linen peeling from the jaw. |
| `bier` | Funeral Bier | 2 tiles | crypt, shrine |  | A wooden litter with carrying poles, a dark pall and two unlit torches. |
| `grave_goods` | Grave Goods | 1 tile | crypt |  | A heap left for the dead: a dented bowl, a boar-tusk necklace, a shield and a small boat. |
| `ossuary_heap` | Ossuary Wheel | 1 tile | crypt, catacomb |  | Thigh bones laid in a perfect wheel around a pile of skulls. |
| `stone_mourner` | Stone Mourner | 1 tile | crypt, graveyard | variant of broken statue | A hooded stone figure, face in its hands, black tear stains below the cowl. |
| `soul_lamp` | Soul Lamp | 1 tile | crypt, shrine | light | A pierced iron lantern on a stone foot with a small blue-white flame that burns no oil. |
| `lich_reliquary` | Bound Reliquary | 1 tile | crypt | light | A glass casket in crossed chains; a hand of bone inside, green light at its fingertips. |

## B. Halls and quarters (28)

Today: one table, one crate stack, one weapon rack.

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `feast_table` | Abandoned Feast | 2 tiles | hall, throne | variant of table | A long table laid for guests who fled: tipped goblets, a boar's skeleton on a platter, a fallen candlestick. |
| `round_table` | Round Table | 2×2 tiles | hall | variant of table | A heavy round table with six stools, cards and coins left mid-game. |
| `war_table` | War Table | 2 tiles | hall, throne | variant of table | A table with a carved relief of the vaults, small wooden soldiers and a dagger through one corner. |
| `broken_table` | Broken Table | 2 tiles | hall, ruin | variant of table | Snapped in the middle, turned on its side as a barricade, arrows stuck in the top. |
| `bench_long` | Hall Bench | 2 tiles | hall |  | A long oak bench, one leg replaced by a stack of bricks. |
| `armchair` | Moth-Eaten Armchair | 1 tile | hall, library |  | A high-backed leather chair with split cushions and straw showing. |
| `hearth_great` | Great Hearth | 2 tiles | hall | light | A wide stone fireplace with a carved mantel, iron dogs and a low fire. |
| `hearth_cold` | Cold Hearth | 2 tiles | hall, ruin |  | The same fireplace long dead: fallen soot, a bird's nest and a cracked mantel. |
| `cauldron_tripod` | Stew Cauldron | 1 tile | hall | light | A black pot on a tripod over embers, ladle in place, something still simmering. |
| `kitchen_block` | Butcher's Block | 1 tile | hall |  | A scarred chopping block with a cleaver, dark stains and a string of onions. |
| `larder_shelf` | Larder Shelves | 2 tiles | hall |  | Shelves of jars, cheeses gone blue, hanging hams and a mouse-gnawed loaf. |
| `wine_rack` | Wine Rack | 2 tiles | hall |  | A lattice of dusty bottles, a few smashed, a purple stain below. |
| `ale_cask` | Great Ale Cask | 2 tiles | hall, mine |  | A giant cask on its cradle with a brass tap, a drip tray and three mugs. |
| `bunk_bed` | Guard Bunks | 2 tiles | hall, cell |  | Two-tier bunks with straw mattresses, a blanket and boots under the lower bed. |
| `canopy_bed` | Canopy Bed | 2×2 tiles | hall, throne |  | A four-poster with torn velvet curtains and a sunken mattress. |
| `bedroll_camp` | Bedroll Camp | 2×2 tiles | hall, cavern |  | Three bedrolls round a dead campfire, a kettle and a pack left open. |
| `wardrobe` | Carved Wardrobe | 1 tile | hall, throne |  | A tall two-door wardrobe, one door ajar on hanging cloaks. |
| `linen_chest` | Linen Chest | 1 tile | hall |  | A flat-lidded chest used as a seat, a folded blanket on top. Plainly not treasure. |
| `mirror_stand` | Tarnished Mirror | 1 tile | hall, throne | moves | A tall oval mirror in a gilt frame; its cloudy glass answers a moving light. |
| `loom` | Standing Loom | 1 tile | hall |  | A wooden loom with a half-woven tapestry, its threads eaten by moths. |
| `harpsichord` | Broken Harpsichord | 2 tiles | hall, throne |  | Lid propped open, strings curling out, half the keys missing. |
| `grandfather_clock` | Stopped Clock | 1 tile | hall, library | moves | A tall case clock with frozen hands whose pendulum still swings. |
| `armor_stand` | Armour Stand | 1 tile | hall, throne | variant of weapon rack | A full empty suit of plate on a post, a halberd in its gauntlet. |
| `shield_rack` | Shield Rack | 2 tiles | hall | variant of weapon rack | Round and kite shields leaning in a wooden rack, each with a worn device. |
| `bow_rack` | Archers' Rack | 2 tiles | hall | variant of weapon rack | Unstrung bows on pegs and a barrel of arrows, fletching sorted by colour. |
| `training_dummy` | Training Dummy | 1 tile | hall |  | A straw man on a turning post, hacked almost through, a pot for a helmet. |
| `archery_butt` | Archery Butt | 1 tile | hall |  | A straw target on an easel, arrows in every ring but the middle one. |
| `trophy_table` | Hunter's Trophies | 1 tile | hall |  | A bear skull, a mounted boar head waiting to be hung, and a jar of claws. |

## C. Libraries, studies and laboratories (22)

Today: one bookcase, repeated wall after wall, and one alchemy bench.

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `bookcase_burnt` | Burnt Bookcase | 2 tiles | library, ruin | variant of bookcase | Charred uprights, shelves of black page-blocks, ash fanned out in front. |
| `bookcase_fallen` | Fallen Bookcase | 2 tiles | library | variant of bookcase | Tipped onto a reading desk, its books spilled in a slope. |
| `bookcase_chained` | Chained Library | 2 tiles | library | variant of bookcase | Every book chained to a rod, one straining outward as if pulled. |
| `scroll_rack` | Scroll Rack | 1 tile | library | variant of bookcase | Diamond pigeonholes of rolled parchment with wax seals and hanging tags. |
| `bookcase_ladder` | Bookcase and Ladder | 2 tiles | library | variant of bookcase | A taller case with a rail ladder and a lantern hooked on the third rung. |
| `lectern` | Lectern | 1 tile | library, shrine |  | A carved eagle holds a great open book on its wings, a ribbon hanging down. |
| `writing_desk` | Scribe's Desk | 1 tile | library |  | A sloped desk with inkwells, cut quills and a half-copied page. |
| `map_table` | Cartographer's Table | 2 tiles | library | variant of table | Unrolled maps held by stones, brass dividers and a candle in a skull. |
| `globe_stand` | Star Globe | 1 tile | library, throne | moves | A brass globe of the constellations, turning slowly in its ring. |
| `orrery` | Orrery | 2×2 tiles | library | moves | Brass planets on geared arms circle a glass sun, one arm bent and ticking. |
| `telescope` | Star Glass | 1 tile | library |  | A long brass telescope on a tripod, uselessly pointed at the ceiling. |
| `book_stack` | Book Towers | 1 tile | library |  | Three leaning piles of books higher than a dwarf, a cup of tea on one. |
| `specimen_jars` | Specimen Shelves | 2 tiles | library | light | Jars of pale things in cloudy fluid, some faintly lit from inside. |
| `skeleton_stand` | Anatomist's Skeleton | 1 tile | library, crypt |  | A wired skeleton on a stand with labels tied to its bones. |
| `alembic_tower` | Great Alembic | 1 tile | library, forge | variant of alchemy bench | Copper still and coiled glass over a small burner, a slow drip into a flask. |
| `reagent_cabinet` | Reagent Cabinet | 1 tile | library |  | Forty tiny drawers with brass pulls, a few open on powders and roots. |
| `summoning_desk` | Occultist's Desk | 1 tile | library, shrine | light | Black candles, a chalked board, a bowl of teeth and a mirror laid face down. |
| `crystal_ball` | Seer's Table | 1 tile | library, shrine | light | A small draped table with a clouded crystal glowing violet from within. |
| `rune_tablet` | Rune Tablet | 1 tile | library, crypt | light | A broken standing tablet, its remaining lines of runes lit in pale gold. |
| `paper_press` | Printing Press | 1 tile | library |  | A wooden screw press with inked type and a string of drying sheets. |
| `herb_dryer` | Herb Racks | 1 tile | library |  | Bundles of hanging herbs on a frame, a mortar and pestle below. |
| `caged_raven` | Raven Perch | 1 tile | library | moves | A tall cage on a stand where a raven turns its head and shuffles. |

## D. Forges and workshops (18)

Today: a rack, a bench, a brazier.

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `anvil_block` | Anvil | 1 tile | forge |  | A horned anvil on an oak stump with a hammer and a half-made blade. |
| `forge_hearth` | Forge Hearth | 2 tiles | forge | light | A brick hearth of white-hot coals under an iron hood, tools along the rim. |
| `bellows_great` | Great Bellows | 2 tiles | forge | moves | A leather bellows on a frame that breathes slowly, up and down. |
| `quench_trough` | Quench Trough | 2 tiles | forge | moves | A stone water trough, tongs on the edge and a curl of steam. |
| `grindstone` | Grindstone | 1 tile | forge |  | A pedal wheel in a wooden frame, a wet streak down the stone. |
| `crucible_stand` | Crucible | 1 tile | forge | light | A tipping pot of molten metal in an iron yoke, bright at the lip. |
| `ingot_stack` | Ingot Stack | 1 tile | forge, mine |  | Iron and copper bars laid crosswise, a stamped seal on each. |
| `mould_table` | Casting Moulds | 2 tiles | forge | variant of table | Sand trays with the hollow shapes of axes, keys and one large tooth. |
| `coal_bin` | Coal Bin | 1 tile | forge, mine |  | A timber bay heaped with coal, a shovel standing in it. |
| `chain_hoist` | Chain Hoist | 1 tile | forge, mine |  | A pulley frame with a hook and a hanging block of iron. |
| `boiler` | Riveted Boiler | 1 tile | forge | light | A squat copper boiler with a glowing grate, a dial and a leaking seam. |
| `pipe_manifold` | Pipework | 2 tiles | forge | moves | Pipes and valve wheels climbing the wall, a joint that hisses steam. |
| `gear_train` | Great Gears | 2 tiles | forge | moves | Three interlocked iron wheels, still turning, that drive nothing any more. |
| `workbench_vise` | Workbench | 2 tiles | forge, mine | variant of table | A thick bench with a vise, planes, files and a drift of shavings. |
| `armour_mannequin` | Unfinished Armour | 1 tile | forge | variant of weapon rack | A breastplate on a post with chalk marks, one pauldron still raw metal. |
| `golem_shell` | Unfinished Golem | 2 tiles | forge |  | A man of iron plates lying on trestles, chest open, no head yet. |
| `slag_heap` | Slag Heap | 1 tile | forge | light | Black glassy waste with a dull red crack running through it. |
| `nail_barrels` | Nail Barrels | 1 tile | forge | variant of crate stack | Two small open casks of nails and rivets, a scoop hanging on one. |

## E. Flooded rooms and cisterns (16)

Today: a well, a fountain, rubble.

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `sluice_wheel` | Sluice Wheel | 1 tile | flooded, sunken |  | A big rusted hand wheel on a post beside a dripping gate. |
| `broken_pipe` | Broken Outfall | 1 tile | flooded | moves | A round pipe mouth in the wall with a steady fall of green water. |
| `rowboat` | Beached Rowboat | 2 tiles | flooded, sunken |  | A small boat with a stove-in plank, one oar and a net. |
| `fishing_nets` | Net Rack | 2 tiles | sunken |  | Nets hung to dry on poles, cork floats and a caught boot. |
| `barnacle_pillar` | Barnacled Pillar | 1 tile | flooded, sunken | variant of pillar | A column crusted white to the old waterline, weed hanging above it. |
| `drowned_statue` | Drowned Statue | 1 tile | flooded, sunken | variant of broken statue | A sea-worn figure, features gone, starfish on one shoulder. |
| `giant_clam` | Giant Clam | 1 tile | sunken | light | A ridged shell wide as a shield, half open on a soft pearl glow. |
| `coral_growth` | Coral Growth | 1 tile | sunken |  | Branching red and bone-white coral grown over a chair. |
| `anchor` | Old Anchor | 1 tile | sunken |  | A ship's anchor leaning on the wall, a coil of chain round its foot. |
| `ship_figurehead` | Figurehead | 1 tile | sunken | variant of broken statue | A carved woman from a ship's prow, paint flaking, eyes still blue. |
| `water_clock` | Water Clock | 1 tile | flooded | moves | Bronze bowls that fill and tip one into another without end. |
| `moss_fountain` | Dry Fountain | 1 tile | flooded, ruin | variant of fountain | Its basin cracked and full of ferns, a stone fish on top with no water. |
| `gargoyle_fountain` | Gargoyle Spout | 1 tile | flooded, gate | variant of fountain | A crouching gargoyle pours a thin stream into a half-round basin. |
| `bathing_pool` | Sunken Bath | 2×2 tiles | flooded, ruin |  | A tiled bath with steps, still water and a floating brush. |
| `reed_bed` | Reed Bed | 1 tile | flooded | moves | Tall pale reeds growing from a break in the floor, stirring. |
| `eel_barrel` | Eel Barrels | 1 tile | flooded, sunken | variant of crate stack | Two wet barrels; something in the left one makes the water twitch. |

## F. Shrines and chapels (18)

Today: one altar, one candelabrum.

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `blood_altar` | Blood Altar | 1 tile | shrine, crypt | variant of altar | A black slab with carved channels, a bowl beneath and a curved knife. |
| `sun_altar` | Sun Altar | 1 tile | shrine, gate | variant of altar | White stone with a gilt sunburst behind, half its rays snapped. |
| `bone_altar` | Bone Altar | 1 tile | shrine, catacomb | variant of altar | Built of ribs and antlers bound with sinew, a horned skull on top. |
| `root_altar` | Root Altar | 1 tile | shrine, cavern | variant of altar | A flat stone gripped by living roots, offerings of fruit and beetles. |
| `toppled_altar` | Desecrated Altar | 1 tile | shrine, ruin | variant of altar | Split in two, scratched with claw marks, its cloth burnt. |
| `prayer_bench` | Kneeling Bench | 1 tile | shrine |  | A small kneeler with worn cushions and a rosary left on the rail. |
| `pews` | Broken Pews | 2 tiles | shrine, ruin |  | Two chapel pews, one overturned across the other. |
| `votive_rack` | Votive Candles | 1 tile | shrine | light | A stepped iron rack of dozens of small red glasses, a third of them lit. |
| `incense_burner` | Censer Stand | 1 tile | shrine | moves | A bronze censer on three legs, a slow ribbon of smoke rising. |
| `offering_bowl` | Offering Bowl | 1 tile | shrine |  | A wide stone bowl of coins, rings and dried petals. |
| `saint_statue` | Saint's Statue | 1 tile | shrine | variant of broken statue | A robed saint, whole, one hand raised, candles at the feet. |
| `faceless_idol` | Faceless Idol | 1 tile | shrine, cavern | variant of broken statue | A squat seated idol, its head a smooth oval polished by hands. |
| `bell_frame` | Chapel Bell | 1 tile | shrine, graveyard |  | A bronze bell in a timber frame, its rope frayed short. |
| `font` | Baptismal Font | 1 tile | shrine | variant of fountain | An eight-sided font with a wooden cover, its water black. |
| `organ` | Bone Organ | 2 tiles | shrine, catacomb |  | A small pipe organ whose pipes are hollowed long bones. |
| `stained_screen` | Stained Screen | 2 tiles | shrine | light | A leaded glass screen lit from behind, a winged figure missing its face. |
| `reliquary_stand` | Relic Stand | 1 tile | shrine |  | A velvet-lined glass case on a pillar, empty but for a dent. |
| `effigy` | Wicker Effigy | 1 tile | shrine, cavern |  | A straw and wicker man tied to a stake, ready to burn. |

## G. Cells, prisons and torture rooms (18)

Today: one cage.

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `cage_skeleton` | Occupied Cage | 1 tile | cell | variant of cage | The same iron cage, its tenant now only bones holding the bars. |
| `cage_broken` | Burst Cage | 1 tile | cell | variant of cage | Bars bent outward from the inside, fur caught on the ends. |
| `cage_beast` | Beast Cage | 2 tiles | cell | variant of cage | A low wide cage with gnawed bones, straw and deep scratches. |
| `stocks` | Stocks | 1 tile | cell, gate |  | A hinged board with holes for neck and wrists, polished by use. |
| `rack` | The Rack | 2 tiles | cell |  | A long frame with rollers, ropes and a lever, the wood stained dark. |
| `iron_maiden` | Iron Maiden | 1 tile | cell |  | A tall iron case standing ajar, spikes inside, a serene face outside. |
| `chair_restraint` | Restraint Chair | 1 tile | cell |  | A heavy chair with leather straps and a drain below. |
| `brand_brazier` | Branding Brazier | 1 tile | cell | variant of brazier, light | A low brazier with three branding irons heating in the coals. |
| `tool_rack` | Gaoler's Tools | 1 tile | cell | variant of weapon rack | Pincers, hooks and saws hung in careful order, one peg empty. |
| `straw_pallet` | Straw Pallet | 2 tiles | cell |  | A heap of dirty straw and a thin blanket, scratches counting days above it. |
| `latrine_bucket` | Cell Corner | 1 tile | cell |  | A bucket, a tin plate, a spoon worn to a point. |
| `key_board` | Key Board Desk | 1 tile | cell, gate |  | A guard's desk below a board of numbered hooks, every key gone. |
| `gibbet` | Standing Gibbet | 1 tile | cell, gate | moves | A post with a man-shaped iron cage that sways a little. |
| `wheel` | Breaking Wheel | 1 tile | cell |  | A cartwheel on a post, cords still tied to the rim. |
| `water_torture` | Drip Stand | 1 tile | cell, flooded | moves | A barrel on a tall stand that lets fall one drop at a time. |
| `cell_bars` | Barred Partition | 2 tiles | cell |  | A free-standing run of iron bars with an open gate, dividing a corner off. |
| `feeding_trough` | Feeding Trough | 2 tiles | cell |  | A long stone trough with a dried crust, claw marks on the rim. |
| `execution_block` | Headsman's Block | 1 tile | cell, throne |  | A notched wooden block, a basket and an axe left standing in it. |

## H. Throne halls and rich rooms (18)

Today: pillars and braziers.

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `throne_bone` | Throne of Bone | 1 tile | throne, crypt | variant of throne | A seat of fused ribs with a fan of spines behind, a skull under each hand. |
| `throne_iron` | Iron Throne of Nails | 1 tile | throne, forge | variant of throne | Black plates and great nails, a red glow in the seams. |
| `throne_broken` | Overthrown Throne | 1 tile | throne, ruin | variant of throne | Lying on its side, the crest hacked off, a banner under it. |
| `side_seat` | Consort's Seat | 1 tile | throne | variant of throne | A smaller gilt chair with rotten blue cushions. |
| `war_banner_stand` | Standing Banner | 1 tile | throne, hall | moves | A tall floor banner on a crossed foot, its cloth moving slightly. |
| `treasure_heap` | Picked-Over Hoard | 1 tile | throne |  | A mound of copper, broken frames and glass gems: all that thieves left. |
| `display_plinth` | Trophy Plinth | 1 tile | throne, hall |  | A marble plinth holding a helmet split by one blow. |
| `gilded_pillar` | Gilded Pillar | 1 tile | throne | variant of pillar | A column wound with a gold vine, stripped as high as a man can reach. |
| `broken_pillar` | Snapped Pillar | 1 tile | throne, ruin | variant of pillar | Broken off at shoulder height, its drum lying beside it. |
| `twisted_pillar` | Twisted Pillar | 1 tile | throne, crypt | variant of pillar | A spiral column of dark stone with faces in the turns. |
| `brazier_dragon` | Dragon Brazier | 1 tile | throne | variant of brazier, light | Three bronze dragons hold up the fire bowl on their wings. |
| `brazier_blue` | Witchfire Brazier | 1 tile | throne, crypt | variant of brazier, light | A skull-rimmed bowl of cold blue flame. |
| `brazier_out` | Dead Brazier | 1 tile | throne, hall | variant of brazier | Tipped and cold, a fan of ash across the floor. Gives no light. |
| `candelabrum_skull` | Skull Candelabrum | 1 tile | throne, crypt | variant of candelabrum, light | Seven candles set in seven skulls on an iron tree. |
| `candelabrum_fallen` | Fallen Candelabrum | 1 tile | throne, ruin | variant of candelabrum | On its side, wax spread in a pale pool. |
| `royal_statue` | King's Statue | 1 tile | throne | variant of broken statue | A crowned king with a sword point-down, the crown chipped by stones. |
| `chained_statue` | Chained Giant | 2×2 tiles | throne |  | A kneeling stone giant in real iron chains, holding up nothing. |
| `petition_desk` | Steward's Desk | 1 tile | throne |  | A gilt desk of sealed petitions, none of them opened. |

## I. Mines (14)

Settings had no furniture of their own until now.

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `ore_cart_full` | Loaded Ore Cart | 1 tile | mine |  | An iron-bound cart off its rails, heaped with ore that glints. |
| `ore_cart_tipped` | Tipped Cart | 2 tiles | mine |  | On its side, its load spilled in a fan. |
| `pit_prop` | Timber Props | 1 tile | mine | variant of pillar | Two raw posts and a lintel holding a bulging ceiling, one post splintering. |
| `ore_vein` | Ore Vein | 1 tile | mine, cavern | light | A shoulder of rock with copper-green metal running through it. |
| `gem_cluster` | Gem Seam | 1 tile | mine, cavern | light | Rough red crystals in a cracked boulder, half chipped out. |
| `tool_barrel` | Pick Barrel | 1 tile | mine | variant of weapon rack | Picks, shovels and a sledge standing in a barrel, a helmet on one handle. |
| `windlass` | Windlass | 1 tile | mine | variant of well | A crank and rope over a square shaft covered by planks. |
| `sorting_table` | Sorting Table | 2 tiles | mine | variant of table | A slatted table of graded stones, a scale and a ledger. |
| `powder_kegs` | Powder Kegs | 1 tile | mine | variant of crate stack | Small kegs marked with a flame, a fuse coil on top. Scenery, not the exploding barrel. |
| `canary_cage` | Canary Cage | 1 tile | mine |  | A little cage on a pole, its door open. |
| `miner_shrine` | Miners' Shrine | 1 tile | mine | variant of altar, light | A niche of stacked stones with a lamp, a lucky boot and small coins. |
| `drill_rig` | Dwarf Drill | 2 tiles | mine, forge |  | A hand-cranked iron auger on a wheeled frame, its bit jammed in rock. |
| `rail_buffer` | Rail Buffers | 1 tile | mine |  | The end of a track: sleepers, two bent rails and a timber stop. |
| `cable_drum` | Rope Drum | 1 tile | mine |  | A wooden drum of thick rope, taller than a dwarf. |

## J. Caves (16)

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `stalagmite_group` | Stalagmites | 1 tile | cavern | variant of pillar | Three wet cones of pale stone, the tallest chest high. |
| `stone_column` | Joined Column | 1 tile | cavern | variant of pillar | A stalagmite and stalactite grown together, thin at the waist. |
| `crystal_giant` | Giant Crystal | 1 tile | cavern | light | Leaning blue prisms taller than a man, light moving inside. |
| `mushroom_tall` | Tower Mushroom | 1 tile | cavern, flooded | light | A man-high mushroom with a glowing frilled underside. |
| `mushroom_shelf` | Shelf Fungus | 1 tile | cavern, flooded |  | A dead trunk with orange plates of fungus like steps. |
| `puffball` | Puffballs | 1 tile | cavern | moves | Three swollen white balls, one breathing out spores now and then. |
| `spider_nest` | Egg Sacs | 1 tile | cavern, crypt | moves | Silk-wrapped sacs in a web between rocks; one of them pulses. |
| `cocooned_victim` | Cocooned Victim | 1 tile | cavern |  | A body-sized cocoon, a boot sticking out at the bottom. |
| `hive_mound` | Beetle Mound | 1 tile | cavern | moves | A tower of chewed earth full of holes, beetles going in and out. |
| `fossil_wall` | Great Fossil | 2 tiles | cavern |  | The curled skeleton of something huge half freed from the rock. |
| `bone_nest` | Beast's Nest | 2×2 tiles | cavern |  | A ring of bones, hides and branches with two broken eggshells. |
| `cave_paintings` | Painted Stone | 1 tile | cavern |  | A flat boulder with ochre hands and running animals. |
| `hot_spring` | Hot Spring | 1 tile | cavern | moves | A ring of yellow-crusted stone round bubbling water. |
| `glow_worm_rock` | Glow-Worm Rock | 1 tile | cavern | light | A boulder hung with threads of tiny green lights. |
| `tree_root_mass` | Root Curtain | 2 tiles | cavern, ruin |  | Thick roots come through the ceiling and into the floor like a wall. |
| `hermit_nook` | Hermit's Nook | 1 tile | cavern |  | A stool, a crate shelf and a wall of tally marks round a tin lamp. |

## K. Churchyards (11)

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `headstone_row` | Headstones | 2 tiles | graveyard |  | Two leaning stones, names lost to lichen. |
| `celtic_cross` | Ring Cross | 1 tile | graveyard |  | A tall knotwork cross on a stepped base. |
| `open_grave` | Open Grave | 2 tiles | graveyard |  | A fresh pit with earth piled beside it and the shovel still in the heap. |
| `family_vault` | Family Vault | 2×2 tiles | graveyard |  | A small stone house for the dead with a barred door and urns on its roof. |
| `angel_statue` | Weeping Angel | 1 tile | graveyard | variant of broken statue | Wings folded, one broken off and leaning at the feet. |
| `dead_tree_noose` | Hanging Tree | 1 tile | graveyard | moves | A bare black tree, a cut rope moving on one branch. |
| `iron_fence` | Grave Railing | 2 tiles | graveyard |  | Rusted spear-point railing round a grave slab. |
| `grave_lantern` | Grave Lantern | 1 tile | graveyard | light | A lantern on a shepherd's hook, a moth going round it. |
| `corpse_cart` | Corpse Cart | 2 tiles | graveyard, crypt |  | A two-wheeled cart under a sheet, one hand showing. |
| `yew_hedge` | Clipped Yew | 1 tile | graveyard |  | An overgrown yew once cut as an urn. |
| `wreath_stand` | Funeral Wreaths | 1 tile | graveyard |  | Three wreaths on a stand, one of them fresh. |

## L. Drowned quarter (8)

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `market_stall_sunk` | Drowned Stall | 2 tiles | sunken |  | A market stall under silt, striped awning in rags, crabs on the counter. |
| `street_lamp_dead` | Bent Street Lamp | 1 tile | sunken |  | A town lamp leaning over, its glass full of water. |
| `house_door_prop` | Doorstep | 1 tile | sunken |  | A front step, a boot scraper and a milk jug: all that is left of a house. |
| `wreck_ribs` | Wreck Ribs | 2×2 tiles | sunken |  | The curved ribs of a small ship, a broken mast between them. |
| `cargo_crates_wet` | Swollen Cargo | 2 tiles | sunken | variant of crate stack | Burst crates of rotten tea and blue porcelain in straw. |
| `kelp_forest` | Kelp | 1 tile | sunken | moves | Tall ribbons of kelp that sway as if still under water. |
| `diving_bell` | Diving Bell | 1 tile | sunken |  | A riveted bronze bell with a small round window, on its chain. |
| `octopus_jar` | Occupied Amphora | 1 tile | sunken | moves | A huge jar; now and then the tip of an arm curls over its lip. |

## M. Ruined halls (11)

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `colossus_head` | Fallen Head | 2×2 tiles | ruin |  | The head of a colossal statue on its cheek, birds nesting in the ear. |
| `colossus_hand` | Stone Hand | 2 tiles | ruin |  | A giant open hand reaching from the floor, its palm worn hollow. |
| `fallen_arch` | Fallen Arch | 2 tiles | ruin |  | An arch lying in its numbered blocks, still in order. |
| `ivy_pillar` | Ivied Pillar | 1 tile | ruin | variant of pillar | A cracked column wrapped in ivy with small white flowers. |
| `fallen_bell` | Fallen Bell | 1 tile | ruin |  | A great cracked bell sunk into the paving where it landed. |
| `fallen_chandelier` | Fallen Chandelier | 2 tiles | ruin, throne |  | A wrecked iron ring, chain piled on it, candles crushed below. |
| `scaffold` | Scaffold | 2 tiles | ruin, gate |  | Builders' poles and planks, a bucket on a rope, abandoned mid-repair. |
| `masonry_blocks` | Dressed Blocks | 1 tile | ruin, gate | variant of rubble | Squared stones on rollers, one with a mason's half-cut face. |
| `rubble_beam` | Rubble and Beams | 1 tile | ruin, mine | variant of rubble | Fallen roof timbers crossed over broken stone, one still smoking. |
| `rubble_statue` | Statue Rubble | 1 tile | ruin | variant of rubble | Broken marble: a foot, a wing, half a smiling mouth. |
| `wild_bramble` | Bramble Thicket | 1 tile | ruin, graveyard |  | A knot of thorns as high as a man, one rag caught in it. |

## N. Gatehouse and guard rooms (7)

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `portcullis_winch` | Gate Winch | 1 tile | gate |  | A great spoked drum with chain that climbs into the ceiling. |
| `ballista` | Old Ballista | 2 tiles | gate, throne |  | A cracked bolt-thrower still aimed at the door, its string rotted. |
| `barricade` | Barricade | 2 tiles | gate, hall |  | Stakes, doors and a cart wheel lashed together in haste. |
| `notice_board` | Notice Board | 1 tile | gate |  | Curling bounties and a patrol list with every name crossed out. |
| `toll_booth` | Toll Counter | 1 tile | gate |  | A barred counter with a slot for coins and a broken scale. |
| `sandbags` | Sandbags | 2 tiles | gate |  | A chest-high wall of sacks, one leaking a thin stream of sand. |
| `drum` | War Drum | 1 tile | gate, hall |  | A wide hide drum on a stand, two bone sticks across it. |

## O. On the floor (walked over) (45)

Look only: figures and rules ignore them. Several looks of each are drawn at random.

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `rug_bear` | Bearskin Rug | floor | hall, throne | variant of rug | Flat pelt with the head still on, one glass eye. |
| `rug_burnt` | Burnt Carpet | floor | ruin, library | variant of rug | A fine carpet with a ragged black hole in it. |
| `runner_red` | Red Runner | floor | throne, shrine | variant of rug | A long threadbare carpet leading towards the far wall. |
| `mosaic_star` | Star Mosaic | floor | throne, ruin |  | A round tiled star, a quarter of it picked out. |
| `mosaic_serpent` | Serpent Mosaic | floor | flooded, ruin |  | A coiled blue serpent in small tiles, seen through dust. |
| `grate_floor` | Floor Grate | floor | cell, flooded |  | An iron drain grate, darkness and a gleam below. |
| `manhole_cover` | Round Hatch | floor | flooded, mine |  | A bolted iron disc stamped with a maker's mark. |
| `papers_scattered` | Scattered Pages | floor | library |  | Torn pages spread as if by a wind, one with a boot print. |
| `broken_glass` | Broken Glass | floor | library, hall |  | Green and clear shards that catch the light. |
| `broken_pottery` | Broken Pottery | floor | hall, crypt |  | A smashed amphora, its base still standing. |
| `coins_spilled` | Spilled Coins | floor | throne, gate |  | A few worn coppers in a trail. Not treasure to pick up. |
| `playing_cards` | Dropped Cards | floor | hall, gate |  | A losing hand face up, the winner's face down. |
| `blood_trail` | Dried Trail | floor | cell, crypt |  | Something heavy was dragged here and stopped. |
| `claw_marks` | Claw Marks | floor | cell, cavern |  | Four deep parallel grooves across the flagstones. |
| `footprints_ash` | Ash Footprints | floor | forge, corridor |  | Bare footprints in ash that end mid-room. |
| `chalk_marks` | Explorer's Chalk | floor | corridor |  | An arrow, a question mark and a crossed-out circle. |
| `snapped_arrows` | Spent Arrows | floor | corridor, gate |  | Broken shafts and one bent head. |
| `dropped_torch` | Dropped Torch | floor | corridor |  | A burnt-out torch and a small scorched fan. |
| `lost_pack` | Lost Pack | floor | corridor |  | A split rucksack, a mouldy ration and a coil of rope. |
| `fallen_adventurer` | Fallen Explorer | floor | corridor, cell |  | A skeleton in old leathers, back to the wall, one arm out. |
| `rusted_weapons` | Rusted Arms | floor | hall, gate |  | A sword and two spearheads rusted into one another. |
| `helmet_lost` | Lost Helmet | floor | corridor, gate |  | A dented helm lying like a bowl, water in it. |
| `dead_rats` | Rat Bones | floor | cell, corridor |  | A tidy little heap of rat skulls. |
| `fish_bones` | Fish Bones | floor | sunken, flooded |  | Picked spines and a scatter of silver scales. |
| `shells` | Shells and Silt | floor | sunken |  | A drift of sand with shells and a crab's claw. |
| `seaweed` | Stranded Weed | floor | sunken, flooded |  | Dark wet weed across the stones. |
| `lily_pads` | Lily Pads | floor | flooded | moves | Pads and one pale flower on shallow water, bobbing. |
| `fern_patch` | Pale Ferns | floor | cavern, ruin |  | Colourless ferns grown without sun. |
| `grass_tufts` | Grass in the Cracks | floor | ruin, graveyard |  | Thin grass and small yellow flowers between slabs. |
| `dead_leaves` | Drifted Leaves | floor | graveyard, ruin |  | Brown leaves gathered in a curve by a draught. |
| `flowers_grave` | Laid Flowers | floor | graveyard, crypt |  | A tied bunch, long dry, with a card. |
| `glow_moss` | Glowing Moss | floor | cavern, flooded | variant of moss, light | Soft teal cushions that light the stones round them. |
| `small_crystals` | Crystal Shoots | floor | cavern, mine | light | Finger-high blue shards pushing up through the floor. |
| `ore_chips` | Ore Chips | floor | mine |  | Glinting waste rock and a broken pick head. |
| `rails_old` | Old Rails | floor | mine |  | A short run of rusted track, sleepers rotted. |
| `coal_spill` | Coal Spill | floor | mine, forge |  | Black lumps and a dusty hand print. |
| `metal_shavings` | Metal Shavings | floor | forge |  | Bright curls of iron swept into a heap. |
| `oil_stain` | Oil Stain | floor | forge, mine | variant of puddle | A dark slick with a rainbow edge. Looks only; it does not burn. |
| `slime_trail` | Slime Trail | floor | flooded, cavern | variant of puddle | A shining wavering ribbon that goes under the wall. |
| `wax_pool` | Wax Pool | floor | shrine | variant of candles | Years of melted candles spread like a frozen puddle. |
| `rose_petals` | Scattered Petals | floor | shrine, throne |  | Dark petals in a ring, one place left empty. |
| `salt_circle` | Broken Salt Line | floor | shrine, crypt | variant of ritual circle | A white ward circle scuffed open on one side. |
| `burst_urn` | Burst Urn | floor | crypt | variant of urn | Ash and shards, and a ring among them. |
| `sand_drift` | Sand Drift | floor | ruin, gate |  | Fine sand blown in and banked in a corner. |
| `loose_flagstone` | Lifted Flagstone | floor | crypt, corridor |  | A slab pushed up from below by a finger's width. |

## P. On the walls (42)

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `tapestry_hunt` | Hunt Tapestry | wall | hall, throne | variant of banner | A wide woven hunt, the stag's side torn away. |
| `tapestry_burnt` | Burnt Tapestry | wall | hall, ruin | variant of banner | Only the top half left, its hem black. |
| `banner_black` | Black Banner | wall | throne, cell | variant of banner | A long black pennant with a broken grey crown and falling ash. |
| `pelt_wall` | Stretched Pelt | wall | hall, cavern |  | A hide laced to a wooden frame. |
| `portrait_noble` | Slashed Portrait | wall | hall, throne |  | A stern lord in a gilt frame, cut from eye to chin. |
| `portrait_empty` | Empty Frame | wall | hall, library |  | A heavy frame with nothing but a paler patch of wall. |
| `mounted_stag` | Stag Head | wall | hall |  | Antlers wide as a door, a cobweb between them. |
| `mounted_beast` | Horned Head | wall | hall, throne |  | The mounted head of something nobody has seen alive. |
| `crossed_axes` | Crossed Axes | wall | hall, gate | variant of shield crest | Two broad axes over a small round shield. |
| `wall_shelf` | Crowded Shelf | wall | library, hall |  | Bottles, a skull, three books and a sleeping cat of stone. |
| `wall_map` | Pinned Map | wall | library, gate |  | A map of the vaults with holes where pins were. |
| `star_chart` | Star Chart | wall | library |  | A round painted sky with a tarnished moving ring. |
| `wall_clock` | Water-Stained Clock | wall | library |  | A plain clock face whose numbers have run. |
| `mask_wall` | Hanging Masks | wall | shrine, cavern |  | Five wooden masks, each with a different mouth. |
| `icon_painted` | Painted Icon | wall | shrine |  | A small gilt panel whose eyes have been scratched out. |
| `prayer_ribbons` | Prayer Ribbons | wall | shrine, graveyard | moves | Hundreds of faded ribbons tied on nails, stirring. |
| `stained_window` | Blind Window | wall | shrine, throne | light | A stained-glass arch lit by a light from nowhere. |
| `gargoyle_wall` | Wall Gargoyle | wall | gate, ruin |  | A stone face with an open mouth, stained by old water. |
| `relief_battle` | Battle Relief | wall | throne, crypt |  | A carved frieze of soldiers, their faces chiselled off. |
| `memorial_plaque` | Name Plaque | wall | crypt, graveyard |  | A stone tablet of small names, one freshly cut. |
| `burial_niche` | Burial Niche | wall | crypt, catacomb | variant of skull niche | A shelf cut in the wall with a shrouded body. |
| `skull_lantern` | Skull Lantern | wall | crypt | variant of sconce, light | A skull on a hook with a candle inside. |
| `sconce_dead` | Dead Sconce | wall | corridor, ruin | variant of sconce | An empty bracket and a tongue of soot above. |
| `sconce_crystal` | Crystal Sconce | wall | cavern, library | variant of sconce, light | A blue shard in an iron claw, burning without heat. |
| `manacles_bones` | Occupied Manacles | wall | cell | variant of chains | Two wrist irons, and in one a skeletal hand. |
| `hook_rail` | Meat Hooks | wall | cell, hall | variant of chains | A rail of iron hooks, one swinging. |
| `tally_scratches` | Day Tally | wall | cell |  | Hundreds of scratched strokes that stop in mid-row. |
| `barred_window` | Barred Opening | wall | cell, gate | light | A small barred square with cold light behind. |
| `arrow_slit` | Arrow Slit | wall | gate | light | A tall slot in the stone, a blade of pale light through it. |
| `tool_wall` | Tool Wall | wall | forge, mine |  | Hammers and tongs outlined in chalk, half of them missing. |
| `pipe_wall` | Wall Pipes | wall | forge, flooded | moves | Two pipes and a valve that lets out a puff of steam. |
| `gear_wall` | Wall Clockwork | wall | forge | moves | Small brass gears turning behind a broken plate. |
| `drain_spout` | Drain Spout | wall | flooded, sunken | moves | A lion's mouth from which water runs down the wall. |
| `waterline_weed` | Hanging Weed | wall | sunken, flooded | variant of roots | Dripping weed above an old white waterline. |
| `net_wall` | Hung Net | wall | sunken |  | A net with glass floats nailed to the wall. |
| `life_ring` | Ship's Wheel | wall | sunken |  | A ship's wheel hung up, two spokes gone. |
| `ivy_wall` | Ivy | wall | ruin, graveyard | variant of roots | A spread of dark ivy pushing at the joints. |
| `bracket_fungus` | Bracket Fungus | wall | cavern, flooded | light | Pale shelves of fungus with glowing rims. |
| `web_great` | Great Web | wall | cavern, crypt | variant of cobweb | A full round web wide as a man, something wrapped in it. |
| `vein_wall` | Bright Vein | wall | mine, cavern | light | A crooked line of metal in the rock that answers your lamp. |
| `crack_glow` | Ember Crack | wall | forge, throne | light | A split in the wall with slow red light behind it. |
| `timber_brace` | Timber Brace | wall | mine |  | Planks and wedges nailed over a bulge in the wall. |

## Q. Hanging overhead (12)

A new place for scenery: above the tiles, thinned out near the camera so it never hides a figure.

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `hanging_cage` | Hanging Cage | overhead | cell, gate | variant of cage, moves | A narrow man-cage on a long chain, turning slowly. |
| `hanging_lantern` | Chain Lantern | overhead | corridor, gate | light | An iron lantern on a chain that swings when it is passed. |
| `hanging_banners` | Row of Pennants | overhead | hall, throne | variant of banner, moves | Small pennants on a line across the room. |
| `hanging_roots` | Ceiling Roots | overhead | cavern, crypt | variant of roots | Fine hairy roots with drops at their ends. |
| `stalactites` | Stalactites | overhead | cavern | moves | A cluster of stone teeth that drip. |
| `hanging_bones` | Bone Chimes | overhead | cavern, shrine | moves | Bones on strings that turn and touch. |
| `hanging_herbs` | Drying Herbs | overhead | library, hall |  | Bundles tied to a beam, lavender and something black. |
| `hanging_chains` | Hoist Chains | overhead | forge, mine | variant of chains, moves | Loose chains and a hook, swaying. |
| `hanging_cocoons` | Hanging Cocoons | overhead | cavern | moves | Three silk bundles; the smallest one twitches. |
| `broken_beam` | Broken Beam | overhead | mine, ruin |  | A roof beam cracked through and held by splinters. |
| `hanging_censer` | Swinging Censer | overhead | shrine | moves | A silver censer on a long chain with a thread of smoke. |
| `hanging_crystal` | Pendant Crystals | overhead | cavern, mine | light | Downward crystals with a slow pulse. |

## R. Doors (24)

Today 87% of doors are the same wooden door. These are looks: a door keeps its own rule (plain, locked, swollen, rune-sealed) in every look.

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `door_crypt` | Tomb Door | door | crypt, catacomb | variant of door | A stone slab carved with a sleeping face, grinding as it opens. |
| `door_bone` | Bone Door | door | catacomb | variant of door | Long bones bound in iron, a jaw for a handle. |
| `door_iron` | Riveted Iron Door | door | forge, gate | variant of door | Heavy plates and rivets with a sliding eye-slot. |
| `door_furnace` | Furnace Door | door | forge | variant of door, light | A cast door with a barred grille and red light behind. |
| `door_cell` | Cell Door | door | cell | variant of door | Thick planks, a food hatch and a small barred window. |
| `door_library` | Panelled Door | door | library | variant of door | Dark carved panels with a brass owl knocker. |
| `door_chapel` | Chapel Door | door | shrine | variant of door | A pointed arch, faded blue paint and iron vine hinges. |
| `door_royal` | Gilded Door | door | throne | variant of door | Two tall leaves with a sun split between them, gold worn thin. |
| `door_mine` | Plank Door | door | mine | variant of door | Rough boards and rope hinges, a warning painted in white. |
| `door_curtain` | Hide Curtain | door | cavern | variant of door | Stitched hides that are pushed aside instead of opened. |
| `door_root` | Root Door | door | cavern, ruin | variant of door | Woven living roots that untwist to let you through. |
| `door_wet` | Drowned Door | door | flooded, sunken | variant of door | Green swollen wood with barnacles and a dripping sill. |
| `door_bulkhead` | Ship's Hatch | door | sunken | variant of door | A round-cornered iron hatch with a wheel in the middle. |
| `door_grave` | Grave Gate | door | graveyard | variant of door | Wrought iron leaves with a rusted winged hourglass. |
| `door_ruin` | Half a Door | door | ruin | variant of door | One leaf hanging from its top hinge, the other gone. |
| `door_double` | Banded Double Door | door | hall, gate | variant of door | Two short leaves with wide iron straps and ring handles. |
| `door_locked_vault` | Vault Lock | door | any | variant of locked door | A look for locked doors: a steel face with a coloured key plate and three bolts that draw back. |
| `door_locked_chain` | Chained Door | door | any | variant of locked door | A look for locked doors: crossed chains and a padlock in its key's colour that falls when opened. |
| `door_stuck_boards` | Boarded Door | door | any | variant of swollen door | A look for doors to break: planks nailed across, splintering blow by blow. |
| `door_stuck_rubble` | Blocked Door | door | any | variant of swollen door | A look for doors to break: half buried by stones that roll away as it gives. |
| `door_rune_eye` | Eye Seal | door | any | variant of rune door, light | A look for sealed doors: a great closed stone eye that opens when its rune is lit. |
| `secret_bookcase` | Bookcase Passage | door | library | variant of secret door | A secret door shaped as a bookcase that swings out. |
| `secret_hearth` | Hearth Passage | door | hall | variant of secret door, light | A secret door behind a fireplace whose back turns. It gives no light until it is found. |
| `secret_tomb` | Tomb Passage | door | crypt | variant of secret door | A secret door behind a wall tomb whose slab slides down. |

## S. Traps (20)

Today: pit, spears, fire glyph. The first ten are new looks for those three rules; the others bring a small rule of their own.

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `pit_spiked` | Spiked Pit | floor | gate, cell | variant of pit | A pit with rusted stakes and an old victim. Rule of the pit. |
| `pit_water` | Drowning Shaft | floor | flooded, sunken | variant of pit | The slab tips into black water. Rule of the pit. |
| `pit_grave` | Collapsing Grave | floor | crypt, graveyard | variant of pit | Earth gives way over a coffin. Rule of the pit. |
| `pit_plank` | Rotten Planks | floor | mine | variant of pit | Boards snap over an old shaft. Rule of the pit. |
| `spear_wall` | Wall Spears | floor | gate, throne | variant of spear | Spears shoot out from the nearest wall. Rule of the spears. |
| `spear_bone` | Bone Spikes | floor | catacomb | variant of spear | Sharpened ribs burst up through the floor. Rule of the spears. |
| `spear_saw` | Saw Slot | floor | forge | variant of spear | A toothed wheel runs along a slot. Rule of the spears. |
| `spear_stalactite` | Falling Spikes | floor | cavern | variant of spear | Loose stone teeth drop from above. Rule of the spears. |
| `glyph_steam` | Steam Jet | floor | forge, flooded | variant of glyph | A floor valve bursts and scalds. Rule of the fire glyph. |
| `glyph_skull` | Skull Glyph | floor | crypt, shrine | variant of glyph | A bone-white sign bursts in green fire. Rule of the fire glyph. |
| `trap_net` | Falling Net | floor | cavern, gate | **new rule** | A weighted net: no wound, but the hero's next turn has half its movement. |
| `trap_gas` | Poison Vent | floor | catacomb, mine | **new rule** | A hiss and green gas: the hero is poisoned (the rule poison already has). |
| `trap_alarm` | Alarm Bells | floor | gate, throne | **new rule** | A tripwire of bells: no wound, but monsters within 5 squares wake. |
| `trap_frost` | Frost Rune | floor | crypt, sunken | **new rule** | Ice grips the boots: 1 damage and one action lost. |
| `trap_boulder` | Rolling Stone | floor | ruin, mine | **new rule** | A stone ball rolls four squares in a line and hits all it meets, foes too. |
| `trap_whirl` | Whirl Rune | floor | library, shrine | **new rule** | The hero is moved to another explored room. |
| `trap_drain` | Hungry Rune | floor | library, shrine | **new rule** | Drinks mana instead of blood: a caster loses 2, anyone else 1 health. |
| `trap_lodestone` | Lodestone Plate | floor | forge | **new rule** | Drags every armoured hero near it to its side; the one who stepped on it loses their action. |
| `trap_maw` | Snapping Floor | floor | cavern, crypt | **new rule** | A flagstone with teeth: 1 damage, and a foe rises there. |
| `trap_ash` | Ash Spout | floor | forge, throne | **new rule** | A cloud of ash hides four squares for two rounds, for both sides. |

## T. Things to use (14)

New set pieces with an action, beside the barrel, lever, statue, chandelier and mine cart.

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `tool_gong` | Bronze Gong | 1 tile | throne, gate | **new rule** | Strike it: every foe within 10 squares wakes, but the noise costs each its next turn. |
| `tool_oil_jar` | Oil Jar | 1 tile | forge, hall | **new rule** | Push it over: four squares of oil that any fire sets alight. |
| `tool_mirror` | Turning Mirror | 1 tile | library, shrine | **new rule** | Turn it to throw light into a dark room and uncover hidden foes there. |
| `tool_spring` | Clear Spring | 1 tile | shrine, cavern | **new rule** | One drink per floor: heals 2, for one hero only. |
| `tool_mana_crystal` | Humming Crystal | 1 tile | library, cavern | **new rule** | One touch per floor: gives back 3 mana. |
| `tool_valve` | Steam Valve | 1 tile | forge, flooded | **new rule** | Turn it: a line of steam scalds whoever stands in it. |
| `tool_bookstand` | Forbidden Book | 1 tile | library | **new rule** | Read it: shows part of the map, and raises the Ash Tide a little. |
| `tool_grindstone` | Whetstone | 1 tile | forge | **new rule** | Sharpen once: the hero's next attack rolls one more die. |
| `tool_beast_pen` | Beast Pen | 1 tile | cell | **new rule** | Open it: a starved hound comes out and bites whoever is nearest, foe or hero. |
| `tool_offering` | Offering Stone | 1 tile | shrine | **new rule** | Leave 50 gold: a small blessing until the end of the floor. |
| `tool_ballista` | Loaded Ballista | 1 tile | gate | **new rule** | One shot down a straight line away from the hero, 4 dice against everything on it. |
| `tool_coffin` | Rattling Coffin | 1 tile | crypt | **new rule** | Open it for gold, or for the skeleton that was rattling. |
| `tool_bell_rope` | Bell Rope | 1 tile | graveyard, shrine | **new rule** | Ring it: the undead on the floor lose their next turn. Once. |
| `tool_ladder` | Rope Ladder | 1 tile | mine, ruin | **new rule** | Two of them on a floor join: climb one and come out at the other. |

## U. Ground (8)

New ground beside water, rubble, chasm, embers and dark.

| Id | Name | Size | Where | Kind | Description |
|---|---|---|---|---|---|
| `ground_mud` | Mud | floor | mine, graveyard | **new rule** | Costs 2 to enter like rubble; boot prints stay in it. |
| `ground_ice` | Ice | floor | sunken, cavern | **new rule** | A hero who stops or turns on it slides one square further, once a turn. Foes keep their feet. |
| `ground_brambles` | Brambles | floor | ruin, graveyard | **new rule** | Ends the move of whoever enters; fire clears it. |
| `ground_web` | Thick Web | floor | cavern, crypt | **new rule** | Holds a figure until it breaks free; spiders cross it freely. |
| `ground_bones` | Bone Field | floor | catacomb | **new rule** | Plain to walk, but noisy: sleeping foes near it wake. |
| `ground_acid` | Acid Pool | floor | flooded, forge | **new rule** | 1 damage to enter, like embers, in glowing green. |
| `ground_grass` | Tall Grass | floor | ruin, graveyard | **new rule** | Hides whoever stands in it, as dark tiles do. |
| `ground_oil` | Spilled Oil | floor | forge, throne | **new rule** | Plain to walk on. Fire reaches it and all of it burns, then it is embers for a while. Only the oil jar spills it. |
