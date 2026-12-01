import { NextFunction, Request, Response } from 'express';
import { addItemToSection, addSection, checkSectionExists, deleteItemFromSection, editItemInSection, getEventDetailByEventId, editSectionDescription, updateAiuSection, deleteSection } from '../service/event-detail.service';
import mongoose from 'mongoose';
import { notFound } from '../../../shared/http/http-error';

const deleteSectionFromEvent = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { eventId, sectionId } = req.params;
        console.log(eventId, sectionId);

        const detail = await deleteSection(eventId, sectionId);

        res.status(200).json({ data: detail });
    } catch (error) {
        next(error);
    }
};

const getEventDetail = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { eventId } = req.params;

        const detail = await getEventDetailByEventId(eventId);

        res.status(200).json({ data: detail });
    } catch (error) {
        next(error);
    }
};

const updateAiuEventSection = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { sectionId, items, eventId } = req.body;

        const updated = await updateAiuSection(sectionId, items, eventId);
        if (!updated) throw notFound('Sección no encontrada');

        res.status(201).json({ data: true });
    } catch (error) {
        next(error);
    }
};

const createSection = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { eventId } = req.params;
        const { name } = req.body;

        const sectionExists = await checkSectionExists(eventId, name);

        if (sectionExists) {
            res.status(400).json({ message: 'Section already exists' });
            return;
        }

        const section = await addSection(eventId, name);
        if (!section) throw notFound('El evento no tiene detalle de cotización');

        res.status(201).json({ data: section });
    } catch (error) {
        next(error);
    }
};

const editSectionDescriptionById = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { sectionId, eventId, description } = req.body;

        await editSectionDescription(eventId, sectionId, description);

        res.status(200).json({ data: true });
    } catch (error) {
        next(error);
    }
};

const upsertItem = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { eventId, sectionId } = req.params;
        const { _id, rentalPrice, owner, costPrice, name, quantity, description, done } = req.body;

        const item = {
            _id: _id ? _id : new mongoose.Types.ObjectId(),
            rentalPrice,
            owner,
            quantity,
            costPrice,
            description,
            name,
            done
        };

        const isEdit = typeof _id === 'string' && _id.trim() !== '';
        const result = isEdit ? await editItemInSection(eventId, sectionId, _id, { ...item }) : await addItemToSection(eventId, sectionId, { ...item });
        if (!result) throw notFound(isEdit ? 'Ítem no encontrado' : 'Sección no encontrada');

        res.status(200).json({ data: item });
    } catch (error) {
        next(error);
    }
};

const deleteItem = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { eventId, sectionId, itemId } = req.params;

        await deleteItemFromSection(eventId, sectionId, itemId);

        res.status(200).json({ data: itemId });
    } catch (error) {
        next(error);
    }
};

export { getEventDetail, createSection, upsertItem, deleteItem, editSectionDescriptionById, updateAiuEventSection, deleteSectionFromEvent };
