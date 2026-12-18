// The card each tabs card is showing (tabs card id -> card id), kept by TabsCard.vue, so that while customizing the
// dashboard can offer that card's options from the tabs card's own buttons. Kept when the tabs card is not on
// screen (the phone's Customize shows a list instead of the cards, and the same tabs card can be shown twice).
import { reactive } from 'vue';
export const tabsActive = reactive({});
