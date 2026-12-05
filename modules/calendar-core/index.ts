// Re-export the native module. On web, it will be resolved to CalendarCoreModule.web.ts
// and on native platforms to CalendarCoreModule.ts
export { default } from './src/CalendarCoreModule';
export * from './src/CalendarCore.types';
