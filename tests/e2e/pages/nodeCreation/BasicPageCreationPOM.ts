import { NodeCreationFormPOM } from './NodeCreationFormPOM';

export class BasicPageCreationPOM extends NodeCreationFormPOM {
  async expectCreatePageAccessible(): Promise<void> {
    await super.expectCreatePageAccessible('page');
  }
}