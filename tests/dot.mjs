import assert from 'node:assert/strict';
import {recommend} from '../browser/dot.mjs';

for(const [query,expected] of [
  ['Necesito ejecutar código','codePanel'],
  ['Quisiera resumir un libro','summary'],
  ['Me gustaría escribir una novela','canvas'],
  ['Genera una ilustración','visionStudio'],
  ['Hazme un cartel','imageStudio'],
  ['¿Puedo hablar contigo?','next'],
  ['Cambia el modelo','models'],
  ['Tema claro','settings'],
  ['Mis proyectos','projects'],
  ['Hola mundo',undefined],
  ['¿Cuánto es 5 + 3?',undefined],
  ['',undefined],
])assert.equal(recommend(query)[0],expected,query);
