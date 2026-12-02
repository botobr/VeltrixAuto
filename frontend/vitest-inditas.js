// A Vitest indítása (npm test).
//
// Windowson a VS Code terminálja a mappát néha kisbetűs meghajtóval nyitja meg (c:\...).
// Ilyenkor a Vitest kétszer tölti be magát, és minden teszt "failed to find the current suite"
// hibával elbukik. Ezért a meghajtó betűjét nagybetűsre írjuk, és úgy indítjuk el a Vitestet.
import { spawn } from 'node:child_process';

const mappa = process.cwd().replace(/^[a-z]:/, (meghajto) => meghajto.toUpperCase());
const argumentumok = process.argv.slice(2);

const vitest = spawn(process.execPath, ['node_modules/vitest/vitest.mjs', ...argumentumok], {
    cwd: mappa,
    stdio: 'inherit',
});

vitest.on('exit', (kod) => {
    if (kod === null) {
        process.exit(1);
    }
    process.exit(kod);
});
