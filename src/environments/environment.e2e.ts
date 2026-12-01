// Pruebas E2E (Playwright): siempre contra lentes-api local. Nunca apuntar a producción, las pruebas escriben datos.
export const environment = {
  production: false,
  apiUrl: 'http://localhost:8080',
  imgUrl: '',
};
