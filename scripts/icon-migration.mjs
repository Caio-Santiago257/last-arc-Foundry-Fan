import { findLastArcIcon, isSystemManagedIcon } from "./item-icons.mjs";

const SYSTEM_ID = "last-arc-analogue";
const ICON_SET_VERSION = 1;

/**
 * Items and Aeons that were imported into a world before the Last Arc icon set
 * still store the old image path. Once per icon-set version, the GM's client
 * swaps every system-chosen image for the new icon. Art a user set by hand
 * (uploads or other modules' paths) is never touched.
 */
export function registerIconMigration() {
  game.settings.register(SYSTEM_ID, "iconSetVersion", { scope: "world", config: false, type: Number, default: 0 });
  Hooks.once("ready", () => {
    if (!game.user?.isGM) return;
    if (game.user !== game.users.activeGM && game.users.activeGM) return;
    if (Number(game.settings.get(SYSTEM_ID, "iconSetVersion")) >= ICON_SET_VERSION) return;
    migrateIcons().catch(error => console.error(`${SYSTEM_ID} | icon migration failed`, error));
  });
}

function itemUpdate(item) {
  if (!isSystemManagedIcon(item.img) && !item.img?.startsWith(`systems/${SYSTEM_ID}/`)) return null;
  const icon = findLastArcIcon(item.toObject(), item.type);
  return icon && icon !== item.img ? { _id: item.id, img: icon } : null;
}

async function migrateIcons() {
  let changed = 0;
  const worldItems = game.items.contents.map(itemUpdate).filter(Boolean);
  if (worldItems.length) { await Item.updateDocuments(worldItems); changed += worldItems.length; }
  for (const actor of game.actors) {
    const updates = actor.items.contents.map(itemUpdate).filter(Boolean);
    if (updates.length) { await actor.updateEmbeddedDocuments("Item", updates); changed += updates.length; }
    if (actor.system?.aeon?.isAeon && isSystemManagedIcon(actor.img)) {
      const icon = findLastArcIcon(actor.toObject(), "npc");
      if (icon && icon !== actor.img) {
        const update = { img: icon };
        if (isSystemManagedIcon(actor.prototypeToken?.texture?.src)) update["prototypeToken.texture.src"] = icon;
        await actor.update(update);
        changed += 1;
      }
    }
  }
  await game.settings.set(SYSTEM_ID, "iconSetVersion", ICON_SET_VERSION);
  if (changed) ui.notifications.info(game.i18n.format("LA.IconsMigrated", { count: changed }));
}
