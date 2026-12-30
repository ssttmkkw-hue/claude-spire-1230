import { CARDS } from '../../src/data/cards.js';
import { POTIONS } from '../../src/data/potions.js';
import { needsTarget } from '../../src/core/combat.js';

/** 把规则动作翻译成界面点按。 */
export const performer = page => async function perform(run, a, i) {
  const click = s => page.click(s);
  const pick = async uid => { await click(`dialog [data-uid="${uid}"]`); await click('dialog [data-do="sheetConfirm"]'); };
  switch (a.type) {
    case 'travel': await click(`[data-node="${a.node}"]`); await click('.mapinfo [data-do="travel"]'); break;
    case 'play': {
      await click(`.hand .card[data-uid="${a.uid}"]`);
      const card = run.combat.hand.find(c => c.uid === a.uid);
      await click(needsTarget(CARDS[card.id]) && (i % 2 || run.combat.enemies.filter(e => e.hp > 0).length > 1) ? `.foe[data-who="${a.target}"] .fig` : '.strip [data-do="confirm"]');
      break;
    }
    case 'mail': await click(`.hand .card[data-uid="${a.uid}"]`); await click(i % 2 ? '.strip [data-do="mail"]' : '.mailbox'); break;
    case 'choose': await click(`.hand .card[data-uid="${a.uid}"]`); await click('.strip [data-do="confirm"]'); break;
    case 'endTurn': await page.sleep(360); await click('.end'); break;
    case 'potion': await click(`.top .slot[data-slot="${a.slot}"]`); await click(POTIONS[run.potions[a.slot]].target ? `.foe[data-who="${a.target}"] .fig` : '.strip [data-do="confirm"]'); break;
    case 'takeCard': case 'takeRelic': case 'buyCard': case 'buyRelic': case 'buyPotion': await click(`[data-do="${a.type}"][data-index="${a.index}"]`); break;
    case 'charter': await click(`[data-kind="${a.kind}"]`); break;
    case 'removeCard': case 'forge': case 'deliver': await click(`[data-do="${a.type}"]`); await pick(a.uid); break;
    case 'event': {
      await click(`[data-option="${a.option}"]`);
      if (a.uids) { for (const uid of a.uids) await click(`dialog [data-uid="${uid}"]`); await click('dialog [data-do="sheetConfirm"]'); }
      else if (a.uid) await pick(a.uid);
      else if (a.slot !== undefined) await click(`dialog [data-slot="${a.slot}"]`);
      break;
    }
    case 'leaveReward': await click('[data-do="leaveReward"]'); if (await page.eval('!!document.querySelector("dialog[open]")')) await click('dialog [data-do="sheetConfirm"]'); break;
    default: await click(`#app [data-do="${a.type}"]`);
  }
};
