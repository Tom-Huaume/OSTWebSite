/** Déclarations minimales du moteur de vues hbs (pas de @types/hbs). */
declare module 'hbs' {
  export function registerPartials(
    directory: string,
    done: (error?: Error | null) => void,
  ): void;
}
