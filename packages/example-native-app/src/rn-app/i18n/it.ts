import type { AppCatalog } from './translate.js'

export const IT: AppCatalog = {
  locale: 'it',
  strings: {
    'app.sections.status': 'Stato',
    'app.sections.about': 'Info',
    'app.status.title': 'Stato dell\'hub',
    'app.status.subtitle': 'Aggiornato alle {{time}}',
    'app.status.refresh': 'Aggiorna',
    'app.status.loadFailed': 'Impossibile caricare lo stato',
    'app.status.retry': 'Riprova',
    'app.status.emptyTitle': 'Niente da mostrare',
    'app.status.emptyBody': 'L\'addon non ha restituito righe.',
    'app.status.columnTitle': 'Dato',
    'app.status.columnValue': 'Valore',
    'app.status.search': 'Cerca',
    'app.status.noMatch': 'Nessuna riga corrisponde.',
    'app.detail.back': 'Indietro',
    'app.detail.value': 'Valore',
    'app.about.hub': 'Indirizzo dell\'hub',
    'app.about.language': 'Lingua',
    'app.about.theme': 'Tema',
    'app.settings.title': 'Impostazioni',
    'app.settings.compact': 'Elenco compatto',
    'app.settings.compactHint': 'Mostra una riga per voce. Resta su questo dispositivo.',
  },
}
