import React from 'react'
import ReactDOM from 'react-dom/client'
import './argus/themes.css'
import './local-ui.css'
import './motion.css'
// import App from './frc-scout-app-FireB.jsx' //For Online DataBase Saving(FireBase)
import App from './frc-scout-local.jsx' //For Local File Saving (Self Hosting)
import { watchTheme } from './argus/theme.js'

watchTheme()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
