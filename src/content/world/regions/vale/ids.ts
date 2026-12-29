// The ids of Harrow Vale's places, chapters, quests, people and meetings. Imports nothing.

export const VALE_PLACES = ['alderwick', 'mill', 'oak', 'thornwood', 'burners', 'shrine', 'sisters', 'barrow', 'pass', 'crown',
  // fallen Varnhold, east of the vale: a ruin over each chapter of the campaign, named as its quest
  'ashgate', 'lanterns', 'bellfield', 'cartographer', 'galleries', 'cinders', 'sunken', 'archive', 'fallinghall', 'throne',
  // the camp of those who came out alive, before the city's gate
  'lastlight',
  // off the main roads, on the map once somebody has told of them
  'weir', 'hermit', 'bones'] as const;
export const VALE_CHAPTERS = ['ashgate', 'lanterns', 'bellfield', 'cartographer', 'galleries', 'cinders', 'sunken', 'archive', 'fallinghall', 'throne'] as const;
export const VALE_FOLK = ['reeve', 'innkeeper', 'priest', 'shepherd', 'burner', 'keeper', 'pell', 'wendle', 'odo', 'archivist'] as const;
export const VALE_LANDS = ['forest', 'peaks', 'streets'] as const;
/** Who is met on the roads (./meetings.ts), in the order they are drawn from: add at the end only. */
export const VALE_MEETINGS = ['axle', 'axle_paid', 'axle_sour', 'giant', 'giant_wakes', 'satyr', 'sphinx', 'family', 'family_fire', 'goose', 'snare', 'wolf_guide', 'deadlight', 'goblins', 'guard', 'cyclops', 'scholar',
  'goblins_2', 'goblins_3', 'sphinx_2', 'sphinx_3', 'satyr_2', 'satyr_3', 'cyclops_2', 'cyclops_3',
  'weir', 'hermit', 'bones'] as const;
