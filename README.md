# Simple Auras
Auras that look after themselves, for Dungeons & Dragons 5e on Foundry VTT.

Walk up to the Paladin and Aura of Protection is on your sheet. Walk away and it's gone. Paladin
auras and aura spells work with no setup, and any other active effect becomes an aura with one checkbox.

![Krusk the Paladin sharing three auras with the allies around him](docs/screenshots/hero.webp)

> **Please note:** I created this module to aid with my own games, and it may not meet your requirements. There are other modules which may suit your specific requirements better, such as [Aura Effects](https://foundryvtt.com/packages/auraeffects).

## How It Works

- **In range, you have it. Out of range, you don't.** The effect is added and removed as tokens
  move, whether it's the ally or the Paladin who moves.
- **The numbers are the Paladin's.** Aura of Protection gives the Paladin's Charisma modifier, and
  the radius grows when the class says it does.
- **The same aura never stacks.** With two Paladins in range, only the strongest Aura of Protection
  counts.
- **It switches off when it should.** An aura stops while its bearer is Incapacitated or dead, and
  comes back when they recover.
- **Walls block it**, and so do closed doors. You can turn that off for each aura.
- **You can see it.** Each aura is drawn on the map, in a color you choose or the player's own.
  Players see the area only for friendly tokens, so it won't give a monster away.

![An ally walks into the aura and gains its effects, then walks out and loses them](docs/screenshots/in-and-out.webp)

The aura travels with the Paladin, picking allies up and dropping them on the way. The Skeleton gets
nothing, however close it is.

![Krusk walks past his allies, and the aura reaches different ones as he goes](docs/screenshots/on-the-move.webp)

On the sheet, each effect names the feature it comes from.

![An ally's effects, with the aura each one comes from](docs/screenshots/effects.png)

Morthos is within 10 feet of Krusk here, but there's a wall between them:

![The aura stops at a wall](docs/screenshots/walls.webp)

## Paladin Auras

Add the feature to a character and put their token on the map. These are recognised:

| Aura | Tested with |
|------------|------------|
| Aura of Protection | D&D 5e system (SRD 5.2), Player's Handbook |
| Aura of Courage | D&D 5e system (SRD 5.2), Player's Handbook |
| Aura of Devotion | D&D 5e system (SRD 5.2), Player's Handbook |
| Aura of Warding | Player's Handbook |
| Aura of Elemental Shielding | Heroes of Faerûn |
| Aura of the Sentinel | Tasha's Cauldron of Everything |

For **Elemental Shielding**, use the feature and apply the damage type you pick to the Paladin. The
aura shares that one.

**Aura of Alacrity** isn't automated. Its bonus lasts until the end of the ally's next turn, not for
as long as they stand in the aura.

The 2014 SRD versions of these features have no active effect to share. Add one to the feature and it
works the same way.

## Spirit Guardians

Cast it, and enemies within 15 feet have half their speed for as long as you concentrate. There's no area
to place: it's drawn for you and moves with the caster. The save and damage stay on the spell's own card.

This replaces the D&D 5e system's own area for the spell, which slows allies and the caster too and stays
on the map when the spell ends. To use the system's version, turn off **Set up known auras automatically** in the module's settings. An aura you
set up on the spell yourself also replaces the built-in one.

If your version of the spell has a **Half Speed** effect, don't apply it from the card as well.

## Other Aura Spells

These work the same way: cast the spell and concentrate. There's no area to place and nothing to apply,
and it all ends with the spell.

| Spell | Allies in the aura get | Tested with |
|------------|------------|------------|
| Aura of Life | Resistance to Necrotic damage | D&D 5e system, Player's Handbook |
| Holy Aura | Advantage on saving throws | D&D 5e system (2014 and 2024) |
| Pass without Trace | +10 to Stealth | D&D 5e system (2014 and 2024) |
| Aura of Purity | Resistance to Poison damage | Player's Handbook |
| Crusader's Mantle | 1d4 extra Radiant damage with weapons | Player's Handbook |
| Circle of Power | A marker: remember the Advantage against magic | Player's Handbook |
| Aura of Vitality | A marker: who's in reach of the healing | Player's Handbook |
| Alustriel's Mooncloak | Half Cover and three Resistances | Heroes of Faerûn |
| Aura of Evasion | Advantage on Dexterity saving throws | Arcana Unleashed |
| Tranquility | Resistance to weapon damage types | World of Warcraft |

Healing, and anything a spell does at the start of a turn, stays on its own card. Where a spell says "creatures
you choose", the aura picks your allies.

Any other concentration spell whose area applies an effect in the D&D 5e system works too. If a creature
was already given the same effect by hand, it doesn't get a second one.

## Monster and Feature Auras

Put the monster on the map and its aura works. It ends when the monster is Incapacitated or dies.

| Aura | What it does | Found on |
|------------|------------|------------|
| Marshal Undead | Undead allies have Advantage on attack rolls and saving throws | Death Knight, Necromancer Archmage, Lord Soth, Lich King Arthas |
| Aura of Authority | Allies have Advantage on attack rolls and saving throws | Hobgoblin Captain, Hobgoblin Warlord |
| Inspiring Presence | Allies have Advantage on attack rolls | Queen Forfallen |
| Aura of Bravery | Allies are immune to Charmed and Frightened | Questing Knight |
| Aura of Dread | Enemies have half their speed | Zhentilar Paladin of Bane |
| Aura of Loyalty | Beasts have Advantage on saving throws | Houndmaster Loksey |
| Aura of Deathly Endurance | Allies have Resistance to Cold, Necrotic and Psychic damage | Warcraft Paladins |
| Smite of Protection | Allies have Half Cover, while the Paladin's effect is switched on | Paladins |

Monsters who cast Spirit Guardians or Pass without Trace get those auras too.

Switch Smite of Protection's effect on after a Divine Smite, and off at the start of the Paladin's next turn.

### Stench, Fear Aura and the Like

Many monsters make creatures near them roll a save or take damage. Those aren't effects you simply have while
in range, so the module won't apply them. It can show you their reach instead.

Turn on **Show monsters' areas to the Gamemaster** in the module's settings. The area moves with the monster and
goes when it dies. Only the Gamemaster sees it, and the rolls stay on the monster's sheet.

![The reach of a Pit Fiend's Fear Aura, a Ghast's Stench and an Azer's Fire Aura](docs/screenshots/reminders.webp)

It knows 55 traits from the official D&D modules, such as Stench, Fear Aura, Fire Aura, Petrifying Gaze and Life
Suppression.

## Any Other Aura

It isn't only for Paladins. Spells, monster traits, magic items and homebrew all work, as long as the
aura means "while you're in range, you have this effect".

1. Open the active effect and go to its **Aura** tab.
2. Tick **Share as an Aura**.
3. Set the radius and who it affects: allies, enemies or everyone.

![A homemade aura that poisons enemies near a Lich](docs/screenshots/homemade.webp)

![The Aura tab](docs/screenshots/aura-tab.png)

**For a spell**, do this on the effect of the caster's copy of the spell. Then cast it and apply the
effect to the caster only. The aura moves with them, and ends when the spell does.

If a spell or feature has no effect, add one first. An aura you set up this way replaces the built-in one,
if there is one.

### What It Doesn't Do
It shares effects and nothing else. It won't roll damage, ask for saves, or trigger anything at the
start or end of a turn.

## Settings

| Setting | Default | What it does |
|------------|------------|------------|
| Set up known auras automatically | On | The Paladin, spell and monster auras above work with no setup |
| Show monsters' areas to the Gamemaster | Off | Draws the reach of traits such as Stench, for the Gamemaster only |

To change
or switch off a single Paladin aura, open its effect and use the **Aura** tab. To change a built-in spell or
monster aura, tick **Share as an Aura** on the item's own effect, or on one you add.

![A Paladin aura's settings, filled in for you](docs/screenshots/preset-tab.png)

## Good to Know

- **A Gamemaster has to be connected.** Their client adds and removes the effects.
- **Auras run on the active scene only.** A token left behind on an old map gives nothing.
- **Walls count while the GM is viewing the active scene.** If the GM looks at another scene, auras
  ignore walls until they come back.
- **Auras are round at the corners**, like the D&D 5e system's own areas. A creature is in one when more than half of
  a square it stands on is. With a 10-foot aura, an ally two squares away diagonally is just outside.
- **Hidden tokens** give off no aura.
- **Aura Effects and Active Auras** do the same job. Use one of them or this, not both, or creatures
  get each aura twice.

## Support Information

### Supported Versions
| Component | Version |
|------------|------------|
| Foundry VTT | v14 (14.367+) |
| D&D 5e System | 6.1.2+ |
| Verified On | Foundry 14.371 / D&D 5e 6.1.2 |

### For Developers
To work on the module, see [CONTRIBUTING.md](CONTRIBUTING.md).

### Reporting Issues
Please report issues [here](https://github.com/IainFielding/Simple-Auras/issues), with your Foundry and D&D 5e versions.

### Credits
Maps in the screenshots are by [Czepeku](https://www.patreon.com/czepeku). Characters and tokens come
with the D&D 5e system; the token art is by [Forgotten Adventures](https://www.forgotten-adventures.net).
