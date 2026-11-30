import type { Translations } from '../types';
import type { vault as en } from '../en/vault';

export const vault: Translations<typeof en> = {
  'vault.lastUpdated': 'Laatst bijgewerkt: {date}',
  'vault.title': 'De Vault', // NL: owner check
  'vault.intro': 'Je privé-dealbreakers. Nooit zichtbaar voor matches.', // NL: owner check
  'vault.encrypted': 'Alle voorkeuren worden versleuteld opgeslagen', // NL: owner check
  'vault.loading': 'Je Vault laden...', // NL: owner check
  'vault.loadingA11y': 'Je Vault laden', // NL: owner check
  'vault.age.title': 'Leeftijdsbereik', // NL: owner check
  'vault.age.min': 'Minimumleeftijd', // NL: owner check
  'vault.age.max': 'Maximumleeftijd', // NL: owner check
  'vault.height.title': 'Lengtebereik (cm)', // NL: owner check
  'vault.height.min': 'Minimumlengte', // NL: owner check
  'vault.height.max': 'Maximumlengte', // NL: owner check
  'vault.height.unit': ' cm',
  'vault.goals.title': 'Relatiedoelen', // NL: owner check
  'vault.goals.hint': 'Kies alles waar je voor openstaat', // NL: owner check
  'vault.goals.casual': 'Casual daten', // NL: owner check
  'vault.goals.dating': 'Daten', // NL: owner check
  'vault.goals.serious': 'Serieuze relatie', // NL: owner check
  'vault.goals.marriage': 'Huwelijk', // NL: owner check
  'vault.lifestyle.title': 'Leefstijlvoorkeuren', // NL: owner check
  'vault.lifestyle.smokers': 'Rokers accepteren', // NL: owner check
  'vault.lifestyle.smokersHint': 'Toon ook mensen die roken', // NL: owner check
  'vault.lifestyle.smokersA11y': 'Rokers accepteren', // NL: owner check
  'vault.lifestyle.drinkers': 'Drinkers accepteren', // NL: owner check
  'vault.lifestyle.drinkersHint': 'Toon ook mensen die alcohol drinken', // NL: owner check
  'vault.lifestyle.drinkersA11y': 'Drinkers accepteren', // NL: owner check
  'vault.lifestyle.parents': 'Ouders accepteren', // NL: owner check
  'vault.lifestyle.parentsHint': 'Toon ook mensen met kinderen', // NL: owner check
  'vault.lifestyle.parentsA11y': 'Mensen met kinderen accepteren', // NL: owner check
  'vault.lifestyle.petOwners': 'Huisdierbezitters accepteren', // NL: owner check
  'vault.lifestyle.petOwnersHint': 'Toon ook mensen met huisdieren', // NL: owner check
  'vault.lifestyle.petOwnersA11y': 'Huisdierbezitters accepteren', // NL: owner check
  'vault.save': 'Dealbreakers opslaan', // NL: owner check
  'vault.clear': 'Alle voorkeuren wissen', // NL: owner check
  'vault.unlock.title': 'Je Vault is open', // NL: owner check
  'vault.unlock.body': 'Alleen jij ziet wat hier staat. We gebruiken het op de achtergrond, zodat mensen die voor jou een duidelijke nee zijn, buiten je dag blijven.', // NL: owner check
  'vault.unlock.gotIt': 'Begrepen', // NL: owner check
  'vault.alert.loadFailed': 'Je Vault-voorkeuren konden niet worden geladen.', // NL: owner check
  'vault.alert.saved': 'Je Vault is bijgewerkt.', // NL: owner check
  'vault.alert.saveFailed': 'Je voorkeuren konden niet worden opgeslagen.', // NL: owner check
  'vault.alert.clearTitle': 'Vault wissen', // NL: owner check
  'vault.alert.clearBody': 'Weet je zeker dat je al je dealbreaker-voorkeuren wilt verwijderen?', // NL: owner check
  'vault.alert.cleared': 'Je Vault is gewist.', // NL: owner check
  'vault.alert.clearFailed': 'Je Vault kon niet worden gewist.', // NL: owner check
};
