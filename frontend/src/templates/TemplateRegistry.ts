import { BaseTemplate } from './BaseTemplate';
import { ClassicTemplate } from './ClassicTemplate';
import { ModernTemplate } from './ModernTemplate';
import { CartoonTemplate } from './CartoonTemplate';

const REGISTRY: Record<string, BaseTemplate> = {
  CLASSIC: new ClassicTemplate(),
  MODERN: new ModernTemplate(),
  CARTOON: new CartoonTemplate()
};

export const TemplateRegistry = {
  /** Get registered template by ID. Falls back to CLASSIC if not found. */
  get(templateId: string): BaseTemplate {
    const key = (templateId || 'CLASSIC').toUpperCase();
    const template = REGISTRY[key];
    
    // ════════════════════════════════════════════════════════════════════
    // FIXED: added warning when template not found
    // ════════════════════════════════════════════════════════════════════
    if (!template) {
      console.warn(`TemplateRegistry: Template "${key}" not found. Falling back to CLASSIC.`);
      return REGISTRY.CLASSIC;
    }
    // ════════════════════════════════════════════════════════════════════
    
    return template;
  },

  /** Get list of all registered templates metadata. */
  getAllMetadata() {
    return Object.values(REGISTRY).map((tmpl) => tmpl.getMetadata());
  },

  /** Get all registered templates list. */
  list(): BaseTemplate[] {
    return Object.values(REGISTRY);
  },

  /** Dynamic registration helper for future expansion templates. */
  register(template: BaseTemplate): void {
    const meta = template.getMetadata();
    REGISTRY[meta.id.toUpperCase()] = template;
  }
};