import './style.css'
import { Game } from './game/engine.ts'
import { Ui } from './game/ui.ts'

const ui = new Ui()
new Game(ui)
