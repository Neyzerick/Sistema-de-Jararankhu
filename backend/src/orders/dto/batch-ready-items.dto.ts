import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsString,
} from 'class-validator';

export class BatchReadyItemsDto {
  @IsArray({ message: 'itemIds debe ser una lista' })
  @ArrayNotEmpty({ message: 'Debes seleccionar al menos un ítem para confirmar' })
  @ArrayMaxSize(100, { message: 'No se pueden procesar más de 100 ítems a la vez' })
  @IsString({ each: true })
  itemIds: string[];
}
