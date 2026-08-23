import type { TaskProvider } from '../../../shared/task-providers'

/** Display name for a task provider. Exhaustive, so a new provider is a compile error. */
export function getTaskProviderLabel(provider: TaskProvider): string {
  switch (provider) {
    case 'github':
      return 'GitHub'
    case 'gitlab':
      return 'GitLab'
    case 'linear':
      return 'Linear'
    case 'jira':
      return 'Jira'
    case 'katana':
      return 'Katana'
  }
}
