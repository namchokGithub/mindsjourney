import { createSavedChoice } from './saved-choice';

/** Routes on the exploration layer. The colors of the transport modes would compete with the map. */
export const FOG_ROUTE_CHOICES = ['plain', 'hidden'] as const;
export type FogRouteChoice = (typeof FOG_ROUTE_CHOICES)[number];

export const fogRoutesChoice = createSavedChoice(
  'mindsjourney.exploration-routes',
  FOG_ROUTE_CHOICES,
);
export const { useChoice: useFogRoutesStore, choose: setFogRoutes } = fogRoutesChoice;
