import { IsNotEmpty, IsString } from 'class-validator';

export class ChangeTableDto {
  @IsString()
  @IsNotEmpty()
  newTableId: string;
}
