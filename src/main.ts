import { mount } from 'svelte'
import '@fontsource/spectral/400.css'
import '@fontsource-variable/hanken-grotesk'
import './app.css'
import App from './App.svelte'

export default mount(App, { target: document.getElementById('app')! })
