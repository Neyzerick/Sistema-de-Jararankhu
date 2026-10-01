import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreateStayDto {
  @IsString()
  @IsOptional()
  tableId?: string;

  @IsString()
  @IsNotEmpty({ message: 'El nombre o número del grupo es obligatorio' })
  clientName: string;

  @IsInt()
  @Min(1, { message: 'Debe ingresar al menos 1 persona' })
  peopleCount: number;

  @IsInt()
  @Min(1)
  @IsOptional()
  requestedHours?: number; // 1 a 8, o 12 (todo el día). Por defecto 1 hora

  @IsString()
  @IsOptional()
  notes?: string;
}
