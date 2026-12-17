// "obsidian" só existe dentro do app; nos testes vira um stub mínimo.
import { registerHooks } from 'node:module';

const STUB = 'data:text/javascript,' + encodeURIComponent('export class Modal {} export class Plugin {} export const moment = () => ({});');
registerHooks({ resolve: (spec, ctx, next) => (spec === 'obsidian' ? { url: STUB, shortCircuit: true } : next(spec, ctx)) });
