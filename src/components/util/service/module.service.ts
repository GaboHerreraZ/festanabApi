import { Module } from '../model/module.model';
import { createBaseService } from '../../../shared/base.service';

const modules = createBaseService(Module);

export { modules };
