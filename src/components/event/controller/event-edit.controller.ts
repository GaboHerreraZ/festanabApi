import mongoose from 'mongoose';
import { addItemToSection, addSection, checkSectionExists, deleteItemFromSection, editItemInSection, getEventDetailByEventId, editSectionDescription, updateAiuSection, deleteSection } from '../service/event-detail.service';
import { asyncHandler } from '../../../shared/http/async-handler';
import { created, noContent, ok } from '../../../shared/http/respond';
import { conflict, notFound } from '../../../shared/http/http-error';
import { AiuSectionBody, ItemBody, ItemParams, SectionBody, SectionDescriptionBody, SectionParams } from '../event.schema';

const getEventDetail = asyncHandler(async (req, res) => {
    ok(res, await getEventDetailByEventId(req.params.eventId));
});

const createSection = asyncHandler(async (req, res) => {
    const { eventId } = req.params;
    const { name } = req.body as SectionBody;

    if (await checkSectionExists(eventId, name)) throw conflict('Ya existe una sección con ese nombre');

    const section = await addSection(eventId, name);
    if (!section) throw notFound('El evento no tiene detalle de cotización');

    created(res, section);
});

const deleteSectionFromEvent = asyncHandler(async (req, res) => {
    const { eventId, sectionId } = req.params as SectionParams;

    const result = await deleteSection(eventId, sectionId);
    if (!result.matchedCount) throw notFound('Evento no encontrado');

    noContent(res);
});

const editSectionDescriptionById = asyncHandler(async (req, res) => {
    const { eventId, sectionId, description } = req.body as SectionDescriptionBody;

    const updated = await editSectionDescription(eventId, sectionId, description);
    if (!updated) throw notFound('Sección no encontrada');

    ok(res, true);
});

const updateAiuEventSection = asyncHandler(async (req, res) => {
    const { sectionId, items, eventId } = req.body as AiuSectionBody;

    const updated = await updateAiuSection(sectionId, items, eventId);
    if (!updated) throw notFound('Sección no encontrada');

    ok(res, true);
});

const upsertItem = asyncHandler(async (req, res) => {
    const { eventId, sectionId } = req.params as SectionParams;
    const { _id, rentalPrice, owner, costPrice, name, quantity, description, done } = req.body as ItemBody;

    const item = {
        _id: _id ? new mongoose.Types.ObjectId(_id) : new mongoose.Types.ObjectId(),
        rentalPrice,
        owner,
        quantity,
        costPrice,
        description,
        name,
        done
    };

    if (_id) {
        const updated = await editItemInSection(eventId, sectionId, _id, { ...item });
        if (!updated) throw notFound('Ítem no encontrado');

        ok(res, item);
        return;
    }

    const added = await addItemToSection(eventId, sectionId, { ...item });
    if (!added) throw notFound('Sección no encontrada');

    created(res, item);
});

const deleteItem = asyncHandler(async (req, res) => {
    const { eventId, sectionId, itemId } = req.params as ItemParams;

    const updated = await deleteItemFromSection(eventId, sectionId, itemId);
    if (!updated) throw notFound('Sección no encontrada');

    noContent(res);
});

export { getEventDetail, createSection, upsertItem, deleteItem, editSectionDescriptionById, updateAiuEventSection, deleteSectionFromEvent };
