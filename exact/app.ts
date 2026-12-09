// The spike's data module: the menu (fixed at build) and sign-in against the existing Cognito
// user pool. Cognito's issuer and its endpoints live on different hosts (COGNITO-1 in
// @exact/oauth's PROVIDERS.md), so both origins are granted.
import type { Answer, Result, Sources } from './app.contract.d.ts';
import { oauth } from '@exact/oauth';
import MENU from './menu.json';
import ES from './messages/es.json';
import EN from './messages/en.json';
import BUILD from './build-info.json'; // scripts/build-info.mjs

const ISSUER = 'https://cognito-idp.us-east-1.amazonaws.com/us-east-1_TQkv0usr7';
const DOMAIN = 'https://83fe3ec07cf7c87ef25b.auth.us-east-1.amazoncognito.com';
const CLIENT_ID = '25ipor4lloeiil6ern62cl3coe';
// Cognito already lists this URL as a callback for the live site's login page (amplify/auth/resource.ts),
// so the spike needs no change to the user pool. The build serves Exact's static callback page there.
const CALLBACK = 'http://localhost:3000/es/login/';

export const grants = [
  'net.fetch https://cognito-idp.us-east-1.amazonaws.com',
  `net.fetch ${DOMAIN}`,
  `auth.session ${DOMAIN}`,
  `auth.callback ${CALLBACK}`,
  'secret.keep verdedulce.session',
].join('\n');

const provider = oauth({
  issuer: ISSUER,
  clientId: CLIENT_ID,
  scopes: ['openid', 'email', 'profile'],
  key: 'verdedulce.session',
  callback: CALLBACK,
  apis: [DOMAIN],
});

const OUT = { signedIn: false, subject: "", expiresAt: 0, scopes: [], error: "", ended: false };

type Dish = Result<'loadMenu'>[number];
type Item = (typeof MENU.items)[number];

const shown = (MENU.items as Item[]).filter((i) => i.available && !i.hidden);
type Locale = 'es' | 'en';
const lang = (l: string): Locale => (l === 'en' ? 'en' : 'es');
const toDish = (i: Item, l: Locale): Dish => ({
  slug: i.slug,
  category: i.category,
  name: i.name[l],
  description: i.description[l],
  priceCents: i.price,
  photo: i.image ? i.image.replace(/^\/menu\//, '') : '',
  calories: i.nutrition.calories,
  protein: i.nutrition.protein,
  fat: i.nutrition.fat,
  carbs: i.nutrition.carbs,
  estimated: i.nutritionEstimated === true,
});

const sources: Sources = {
  // The URL's locale (/es, /en) picks the language; menu.json carries both.
  loadMenu: async ([l]) => shown.map((i) => toDish(i, lang(l))),
  loadCategories: async ([l]) => MENU.categories.map((c) => ({ id: c.id, name: c.name[lang(l)] })),
  messages: async ([l]) => (lang(l) === 'en' ? EN : ES),
  dishPages: async () => shown.map((i) => i.slug),
  // The footer's copyright year (#77): the build's, as on the live site.
  thisYear: async () => ({ year: BUILD.year }),
  session: async ([wanted], store) => (wanted ? provider.session(store) : OUT),
  signIn: (_a, store) => provider.signIn(store),
  signOut: (_a, store) => provider.signOut(store),
  me: async ([signedIn], store) => {
    if (!signedIn) return { email: '' };
    const info = (await provider.json(store, `${DOMAIN}/oauth2/userInfo`)) as { email?: string };
    return { email: String(info.email ?? '') };
  },
};
export const answer: Answer = (source, args, store, storage, native) => sources[source](args, store, storage, native);
