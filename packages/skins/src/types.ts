export interface SkinTokens {
  bg: string;
  card: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  radius: string;
  line: string;
  displayFont: string;
  sansFont: string;
  textFont: string;
  density: string;
}

export interface SkinDefinition {
  id: string;
  name: string;
  tokens: SkinTokens;
}
