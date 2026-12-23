// Corre os testes no browser (este PC não tem Node).
const o = document.getElementById('o'); const log = s => { o.textContent += s + '\n'; };
const cl = console.log; console.log = (...a) => { cl(...a); log('  ' + a.join(' ')); };
export default (name, fn) => { try { fn(); log('OK    ' + name); } catch (e) { log('FALHA ' + name + ': ' + e.message); } };
