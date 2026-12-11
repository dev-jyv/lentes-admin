// Archivos importados como texto con `with { loader: 'text' }` (esbuild de Angular), p. ej. index.html en un spec.
declare module '*.html' {
  const content: string;
  export default content;
}
