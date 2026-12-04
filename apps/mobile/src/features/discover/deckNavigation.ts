/** The navigation calls the deck's helpers make; the deck passes its own navigation in. */
export interface DeckNavigation {
  navigate: (screen: string, params?: object) => void;
}
