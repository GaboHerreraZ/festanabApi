import { Service } from '../model/service.model';
import { createBaseService } from '../../../shared/base.service';

/** Catálogo de servicios que se le pueden cobrar a un empleado en un evento. */
const serviceCatalog = createBaseService(Service);

export { serviceCatalog };
