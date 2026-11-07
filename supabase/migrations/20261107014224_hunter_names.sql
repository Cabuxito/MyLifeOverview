-- Hunter names for the hero catalog: the looks, classes and auras now match the hunter theme and their artwork
-- (public/hero/avatars and public/hero/classes). Only display names change; codes, and so images, stay the same.

update public.game_cosmetics c
   set name = n.name
  from (values
    ('avatar_person', 'Cazador'),
    ('avatar_mage', 'Hechicera'),
    ('avatar_ninja', 'Asesino'),
    ('avatar_elf', 'Arquera élfica'),
    ('avatar_hero', 'Paladín'),
    ('avatar_vampire', 'Señor vampiro'),
    ('avatar_robot', 'Autómata rúnico'),
    ('avatar_fairy', 'Caballera alada'),
    ('avatar_dragon', 'Sangre de dragón'),
    ('avatar_genie', 'Reina del éter'),
    ('aura_lime', 'Jade'),
    ('aura_cyan', 'Escarcha'),
    ('aura_pink', 'Cerezo'),
    ('aura_flame', 'Brasa'),
    ('aura_violet', 'Abismo')
  ) as n (code, name)
 where c.code = n.code;

update public.game_classes c
   set name = n.name
  from (values
    ('guerrero', 'Berserker'),
    ('sabio', 'Arcanista'),
    ('druida', 'Sanador')
  ) as n (code, name)
 where c.code = n.code;
